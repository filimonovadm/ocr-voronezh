import { FastifyInstance } from 'fastify';
import { v4 as uuidv4 } from 'uuid';
import { TypedValues } from 'ydb-sdk';
import { getDriver } from '../db/client';
import { requireAuth } from '../middleware/auth';
import { optStr } from '../db/params';
import { queryRows, execQuery } from '../db/helpers';

export async function familyRoutes(app: FastifyInstance): Promise<void> {
  app.get('/', { preHandler: requireAuth }, async (request, reply) => {
    const driver = await getDriver();
    const rows = await queryRows(driver,
      `SELECT fm.id, fm.relationship, fm.created_at, u.id AS member_id, u.name AS member_name, u.email AS member_email, u.city AS member_city
       FROM family_members AS fm LEFT JOIN users AS u ON u.id = fm.member_user_id
       WHERE fm.owner_user_id = $uid;`,
      { $uid: TypedValues.utf8(request.user.id) }
    );
    return reply.send({ success: true, data: { members: rows } });
  });

  app.post('/', {
    preHandler: requireAuth,
    schema: {
      body: {
        type: 'object',
        properties: {
          email: { type: ['string', 'null'], maxLength: 254 },
          phone: { type: ['string', 'null'], maxLength: 32 },
          relationship: { type: ['string', 'null'], maxLength: 50 },
        },
      },
    },
  }, async (request, reply) => {
    const { email, phone, relationship } = request.body as { email?: string; phone?: string; relationship?: string };
    if (!email && !phone) return reply.status(400).send({ success: false, error: 'email or phone required' });

    const driver = await getDriver();
    const field = email ? 'email' : 'phone';
    const identifier = (email || phone)!;

    const memberRows = await queryRows(driver,
      `SELECT id FROM users WHERE ${field} = $val LIMIT 1;`,
      { $val: TypedValues.utf8(identifier) }
    );
    if (!memberRows.length) return reply.status(404).send({ success: false, error: 'User not found' });

    const member_id = String(memberRows[0].id);
    const id = uuidv4();
    const now = Date.now();

    await execQuery(driver,
      `UPSERT INTO family_members (id, owner_user_id, member_user_id, relationship, created_at)
       VALUES ($id, $owner, $member, $rel, $now);`,
      { $id: TypedValues.utf8(id), $owner: TypedValues.utf8(request.user.id), $member: TypedValues.utf8(member_id), $rel: optStr(relationship), $now: TypedValues.uint64(now) }
    );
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
