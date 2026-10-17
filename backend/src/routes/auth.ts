import { FastifyInstance } from 'fastify';
import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import { TypedValues } from 'ydb-sdk';
import { getDriver } from '../db/client';
import { requireAuth } from '../middleware/auth';
import { optStr } from '../db/params';
import { queryRows, execQuery, executeTransaction } from '../db/helpers';
import { normalizeEmail } from '../utils/email';
import {
  ConsentAcceptance,
  buildConsentsRequired,
  buildConsentsSummary,
  contextFromRequest,
  familyMemberSubjectKey,
  findMissingRequiredConsent,
  getCurrentConsents,
  insertConsentRow,
  isConsentEnforced,
  resolveConsentEvents,
  userSubjectKey,
} from '../services/consents';

const rateLimit = { max: 10, timeWindow: '1 minute' };
const ALLOWED_AVATAR_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

const consentsBodySchema = {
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
};

const registerOpts = {
  config: { rateLimit },
  schema: {
    body: {
      type: 'object',
      required: ['password', 'name'],
      properties: {
        email: { type: ['string', 'null'], maxLength: 254 },
        phone: { type: ['string', 'null'], maxLength: 32 },
        password: { type: 'string', minLength: 8, maxLength: 128 },
        name: { type: 'string', minLength: 1, maxLength: 100 },
        city: { type: ['string', 'null'], maxLength: 100 },
        consents: consentsBodySchema,
      },
    },
  },
};

const loginOpts = {
  config: { rateLimit },
  schema: {
    body: {
      type: 'object',
      required: ['password'],
      properties: {
        email: { type: ['string', 'null'], maxLength: 254 },
        phone: { type: ['string', 'null'], maxLength: 32 },
        password: { type: 'string', maxLength: 128 },
      },
    },
  },
};

const updateMeOpts = {
  schema: {
    body: {
      type: 'object',
      properties: {
        name: { type: 'string', minLength: 1, maxLength: 100 },
        city: { type: 'string', maxLength: 100 },
        level: { type: 'string', maxLength: 32 },
        avatar_url: { type: 'string', maxLength: 500 },
        phone: { type: 'string', minLength: 5, maxLength: 32, pattern: '^\\+?[0-9\\s()-]+$' },
      },
      additionalProperties: false,
    },
  },
};

const avatarUploadOpts = {
  config: { rateLimit },
};

export async function authRoutes(app: FastifyInstance): Promise<void> {
  app.post('/register', registerOpts, async (request, reply) => {
    const { email, phone, password, name, city, consents } = request.body as {
      email?: string;
      phone?: string;
      password: string;
      name: string;
      city?: string;
      consents?: ConsentAcceptance[] | null;
    };

    const normalizedEmail = normalizeEmail(email);
    const trimmedPhone = phone != null ? phone.trim() : undefined;

    if (!password || !name || (!normalizedEmail && !trimmedPhone)) {
      return reply.status(400).send({ success: false, error: 'name, password and email or phone are required' });
    }

    const driver = await getDriver();
    const identifier = normalizedEmail || trimmedPhone!;
    const field = normalizedEmail ? 'email' : 'phone';

    const existing = await queryRows(driver, `SELECT id FROM users WHERE ${field} = $val;`, { $val: TypedValues.utf8(identifier) });
    if (existing.length > 0) {
      return reply.status(409).send({ success: false, error: 'User already exists' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const id = uuidv4();
    const now = Date.now();

    const consentContext = contextFromRequest(request, id, 'self', 'web_register');
    const resolvedConsents = resolveConsentEvents(consents, () => userSubjectKey(id), consentContext, now);
    if (!resolvedConsents.ok) {
      return reply.status(resolvedConsents.error.status).send(resolvedConsents.error.body);
    }

    if (isConsentEnforced()) {
      const missing = findMissingRequiredConsent(consents);
      if (missing) {
        return reply.status(400).send({
          success: false,
          error: `Missing required consent: ${missing.code}`,
          code: 'CONSENT_REQUIRED',
        });
      }
    }

    await executeTransaction(driver, async (session) => {
      await session.executeQuery(
        `UPSERT INTO users (id, email, phone, password_hash, name, city, level, avatar_url, role, created_at, updated_at)
         VALUES ($id, $email, $phone, $password_hash, $name, $city, $level, $avatar_url, $role, $created_at, $updated_at);`,
        {
          $id: TypedValues.utf8(id),
          $email: optStr(normalizedEmail),
          $phone: optStr(trimmedPhone),
          $password_hash: TypedValues.utf8(passwordHash),
          $name: TypedValues.utf8(name),
          $city: optStr(city),
          $level: TypedValues.utf8('beginner'),
          $avatar_url: optStr(null),
          $role: TypedValues.utf8('athlete'),
          $created_at: TypedValues.uint64(now),
          $updated_at: TypedValues.uint64(now),
        }
      );
      for (const row of resolvedConsents.rows) {
        await insertConsentRow(session, row);
      }
    });

    const token = app.jwt.sign({ id, email: normalizedEmail || trimmedPhone, role: 'athlete' }, { expiresIn: '7d' });
    return reply.status(201).send({ success: true, data: { token, user: { id, email: normalizedEmail, phone: trimmedPhone, name, city, role: 'athlete' } } });
  });

  app.post('/login', loginOpts, async (request, reply) => {
    const { email, phone, password } = request.body as { email?: string; phone?: string; password: string };
    const normalizedEmail = normalizeEmail(email);
    const trimmedPhone = phone != null ? phone.trim() : undefined;

    if (!password || (!normalizedEmail && !trimmedPhone)) {
      return reply.status(400).send({ success: false, error: 'Credentials required' });
    }

    const driver = await getDriver();
    const identifier = normalizedEmail || trimmedPhone!;
    const field = normalizedEmail ? 'email' : 'phone';

    const rows = await queryRows(driver,
      `SELECT id, email, phone, name, city, role, password_hash FROM users WHERE ${field} = $val LIMIT 1;`,
      { $val: TypedValues.utf8(identifier) }
    );

    if (!rows.length) return reply.status(401).send({ success: false, error: 'Invalid credentials' });

    const user = rows[0];
    const valid = await bcrypt.compare(password, String(user.password_hash));
    if (!valid) return reply.status(401).send({ success: false, error: 'Invalid credentials' });

    const token = app.jwt.sign(
      { id: String(user.id), email: String(user.email || user.phone), role: String(user.role) },
      { expiresIn: '7d' }
    );
    return reply.send({ success: true, data: { token, user: { id: user.id, email: user.email, phone: user.phone, name: user.name, city: user.city, role: user.role } } });
  });

  app.get('/me', { preHandler: requireAuth }, async (request, reply) => {
    const driver = await getDriver();
    const rows = await queryRows(driver,
      'SELECT id, email, phone, name, city, level, avatar_url, role, created_at FROM users WHERE id = $id LIMIT 1;',
      { $id: TypedValues.utf8(request.user.id) }
    );
    if (!rows.length) return reply.status(404).send({ success: false, error: 'User not found' });

    const familyRows = await queryRows(driver,
      'SELECT id FROM family_members WHERE owner_user_id = $uid;',
      { $uid: TypedValues.utf8(request.user.id) }
    );
    const subjectKeys = [
      userSubjectKey(request.user.id),
      ...familyRows.map((r) => familyMemberSubjectKey(String(r.id))),
    ];
    const now = Date.now();
    const currentConsents = await getCurrentConsents(driver, subjectKeys);

    return reply.send({
      success: true,
      data: {
        ...rows[0],
        consents: buildConsentsSummary(currentConsents, now),
        consents_required: buildConsentsRequired(currentConsents, request.user.id, now),
      },
    });
  });

  app.put('/me', { ...updateMeOpts, preHandler: requireAuth }, async (request, reply) => {
    const { name, city, level, avatar_url, phone } = request.body as { name?: string; city?: string; level?: string; avatar_url?: string; phone?: string };

    const trimmedName = name != null ? name.trim().replace(/\s+/g, ' ') : undefined;
    if (name != null && !trimmedName) {
      return reply.status(400).send({ success: false, error: 'name must not be empty' });
    }

    const trimmedPhone = phone != null ? phone.trim().replace(/\s+/g, ' ') : undefined;

    const driver = await getDriver();
    if (trimmedPhone) {
      // Телефон может быть логином (регистрация по телефону) — не даём занять чужой.
      const taken = await queryRows(driver,
        'SELECT id FROM users WHERE phone = $phone AND id != $id LIMIT 1;',
        { $phone: TypedValues.utf8(trimmedPhone), $id: TypedValues.utf8(request.user.id) }
      );
      if (taken.length) {
        return reply.status(409).send({ success: false, error: 'Этот телефон уже используется другим аккаунтом' });
      }
    }
    const now = Date.now();
    await execQuery(driver,
      `UPDATE users SET name = COALESCE($name, name), city = COALESCE($city, city),
       level = COALESCE($level, level), avatar_url = COALESCE($avatar_url, avatar_url),
       phone = COALESCE($phone, phone),
       updated_at = $now WHERE id = $id;`,
      { $name: optStr(trimmedName), $city: optStr(city), $level: optStr(level), $avatar_url: optStr(avatar_url), $phone: optStr(trimmedPhone), $now: TypedValues.uint64(now), $id: TypedValues.utf8(request.user.id) }
    );
    return reply.send({ success: true, data: { updated: true } });
  });

  app.post('/me/avatar', { ...avatarUploadOpts, preHandler: requireAuth }, async (request, reply) => {
    const filePart = await request.file().catch(() => undefined);
    if (!filePart) {
      return reply.status(400).send({ success: false, error: 'No file uploaded' });
    }

    if (!ALLOWED_AVATAR_MIME_TYPES.has(filePart.mimetype)) {
      return reply.status(400).send({ success: false, error: 'Unsupported file type. Allowed: image/jpeg, image/png, image/webp' });
    }

    let buffer: Buffer;
    try {
      buffer = await filePart.toBuffer();
    } catch {
      return reply.status(413).send({ success: false, error: 'File too large (max 512KB)' });
    }

    const driver = await getDriver();
    const now = Date.now();
    const avatarUrl = `/api/users/${request.user.id}/avatar?v=${now}`;

    await executeTransaction(driver, async (session) => {
      await session.executeQuery(
        `UPSERT INTO user_avatars (user_id, mime, data, updated_at) VALUES ($user_id, $mime, $data, $updated_at);`,
        {
          $user_id: TypedValues.utf8(request.user.id),
          $mime: TypedValues.utf8(filePart.mimetype),
          $data: TypedValues.bytes(buffer),
          $updated_at: TypedValues.uint64(now),
        }
      );
      await session.executeQuery(
        `UPDATE users SET avatar_url = $avatar_url, updated_at = $now WHERE id = $id;`,
        {
          $avatar_url: TypedValues.utf8(avatarUrl),
          $now: TypedValues.uint64(now),
          $id: TypedValues.utf8(request.user.id),
        }
      );
    });

    return reply.send({ success: true, data: { avatar_url: avatarUrl } });
  });

  app.delete('/me/avatar', { preHandler: requireAuth }, async (request, reply) => {
    const driver = await getDriver();
    const now = Date.now();

    await executeTransaction(driver, async (session) => {
      await session.executeQuery(
        `DELETE FROM user_avatars WHERE user_id = $id;`,
        { $id: TypedValues.utf8(request.user.id) }
      );
      // COALESCE can't clear a column, so avatar_url is set explicitly to NULL here
      // (unlike PUT /me above, which intentionally preserves unset fields via COALESCE).
      await session.executeQuery(
        `UPDATE users SET avatar_url = NULL, updated_at = $now WHERE id = $id;`,
        { $now: TypedValues.uint64(now), $id: TypedValues.utf8(request.user.id) }
      );
    });

    return reply.send({ success: true, data: { avatar_url: null } });
  });
}
