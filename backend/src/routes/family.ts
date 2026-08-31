import { FastifyInstance } from 'fastify';
import { v4 as uuidv4 } from 'uuid';
import { TypedValues } from 'ydb-sdk';
import { getDriver } from '../db/client';
import { requireAuth } from '../middleware/auth';
import { optStr, optUint32 } from '../db/params';
import { queryRows, execQuery, executeTransaction } from '../db/helpers';
import {
  ConsentAcceptance,
  buildConsentsRequired,
  contextFromRequest,
  familyMemberSubjectKey,
  getCurrentConsents,
  insertConsentRow,
  isConsentEnforced,
  resolveConsentEvents,
  userSubjectKey,
} from '../services/consents';

export async function familyRoutes(app: FastifyInstance): Promise<void> {
  app.get('/', { preHandler: requireAuth }, async (request, reply) => {
    const driver = await getDriver();
    const rows = await queryRows(driver,
      `SELECT fm.id, fm.relationship, fm.full_name, fm.birth_year, fm.member_user_id, fm.created_at,
              u.name AS member_name, u.email AS member_email
       FROM family_members AS fm
       LEFT JOIN users AS u ON u.id = fm.member_user_id
       WHERE fm.owner_user_id = $uid;`,
      { $uid: TypedValues.utf8(request.user.id) }
    );
    const members = rows.map((r: Record<string, unknown>) => {
      const fullName = r.full_name ? String(r.full_name) : '';
      const memberName = r.member_name ? String(r.member_name) : '';
      const memberUserId = r.member_user_id ? String(r.member_user_id) : '';
      return {
        id: String(r.id),
        name: fullName || memberName || '',
        relationship: r.relationship ? String(r.relationship) : undefined,
        birthYear: r.birth_year ? Number(r.birth_year) : undefined,
        memberUserId: memberUserId && memberUserId !== '' ? memberUserId : undefined,
      };
    });
    return reply.send({ success: true, data: { members } });
  });

  app.post('/', {
    preHandler: requireAuth,
    schema: {
      body: {
        type: 'object',
        properties: {
          name: { type: ['string', 'null'], maxLength: 100 },
          email: { type: ['string', 'null'], maxLength: 254 },
          phone: { type: ['string', 'null'], maxLength: 32 },
          relationship: { type: ['string', 'null'], maxLength: 50 },
          birth_year: { type: ['integer', 'null'], minimum: 1900, maximum: 2100 },
          consents: {
            type: ['array', 'null'],
            maxItems: 10,
            items: {
              type: 'object',
              required: ['code', 'version', 'accepted'],
              properties: {
                code: { type: 'string', maxLength: 64 },
                version: { type: 'string', maxLength: 32 },
                accepted: { type: 'boolean' },
              },
            },
          },
        },
      },
    },
  }, async (request, reply) => {
    const { name, email, phone, relationship, birth_year, consents } = request.body as {
      name?: string; email?: string; phone?: string; relationship?: string; birth_year?: number;
      consents?: ConsentAcceptance[] | null;
    };

    const driver = await getDriver();
    const id = uuidv4();
    const now = Date.now();

    // pd_processing is attributed to the parent's own subject key even here (not to the child) —
    // photo_distribution is the one consent type collected on the child's behalf. See
    // .agent/tasks/consent/handoff.md.
    const consentContext = contextFromRequest(request, request.user.id, 'legal_representative', 'web_family_add');
    const resolvedConsents = resolveConsentEvents(
      consents,
      (consentType) => (consentType === 'photo_distribution' ? familyMemberSubjectKey(id) : userSubjectKey(request.user.id)),
      consentContext,
      now
    );
    if (!resolvedConsents.ok) {
      return reply.status(resolvedConsents.error.status).send(resolvedConsents.error.body);
    }
    // Намеренно НЕ findMissingRequiredConsent(consents), как в /auth/register и гостевой брони:
    // там сохранённого состояния ещё нет, а здесь pd_processing родителя уже в реестре, и форма
    // добавления родственника шлёт только photo_distribution — проверка тела отвергала бы всё.
    if (isConsentEnforced()) {
      const currentConsents = await getCurrentConsents(driver, [userSubjectKey(request.user.id)]);
      const stillRequired = buildConsentsRequired(currentConsents, request.user.id, now);
      if (stillRequired.length > 0) {
        return reply.status(400).send({
          success: false,
          error: `Missing required consent: ${stillRequired[0].code}`,
          code: 'CONSENT_REQUIRED',
        });
      }
    }

    // Standalone profile path: name provided (no email/phone lookup)
    if (name) {
      await executeTransaction(driver, async (session) => {
        await session.executeQuery(
          `UPSERT INTO family_members (id, owner_user_id, member_user_id, full_name, relationship, birth_year, created_at)
           VALUES ($id, $owner, $member, $name, $rel, $by, $now);`,
          {
            $id: TypedValues.utf8(id),
            $owner: TypedValues.utf8(request.user.id),
            $member: TypedValues.utf8(''),
            $name: TypedValues.utf8(name.trim()),
            $rel: optStr(relationship),
            $by: optUint32(birth_year ?? null),
            $now: TypedValues.uint64(now),
          }
        );
        for (const row of resolvedConsents.rows) {
          await insertConsentRow(session, row);
        }
      });
      return reply.status(201).send({ success: true, data: { id } });
    }

    // Legacy path: link by email/phone
    if (!email && !phone) return reply.status(400).send({ success: false, error: 'name, email or phone required' });

    const field = email ? 'email' : 'phone';
    const identifier = (email || phone)!;

    const memberRows = await queryRows(driver,
      `SELECT id FROM users WHERE ${field} = $val LIMIT 1;`,
      { $val: TypedValues.utf8(identifier) }
    );
    if (!memberRows.length) return reply.status(404).send({ success: false, error: 'User not found' });

    const member_id = String(memberRows[0].id);

    await executeTransaction(driver, async (session) => {
      await session.executeQuery(
        `UPSERT INTO family_members (id, owner_user_id, member_user_id, relationship, created_at)
         VALUES ($id, $owner, $member, $rel, $now);`,
        { $id: TypedValues.utf8(id), $owner: TypedValues.utf8(request.user.id), $member: TypedValues.utf8(member_id), $rel: optStr(relationship), $now: TypedValues.uint64(now) }
      );
      for (const row of resolvedConsents.rows) {
        await insertConsentRow(session, row);
      }
    });
    return reply.status(201).send({ success: true, data: { id } });
  });

  app.delete('/:id', { preHandler: requireAuth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const driver = await getDriver();
    await execQuery(driver,
      'DELETE FROM family_members WHERE id = $id AND owner_user_id = $uid;',
      { $id: TypedValues.utf8(id), $uid: TypedValues.utf8(request.user.id) }
    );
    return reply.send({ success: true, data: { removed: true } });
  });
}
