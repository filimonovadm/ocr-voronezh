import { FastifyInstance } from 'fastify';
import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import { TypedValues } from 'ydb-sdk';
import { getDriver } from '../db/client';
import { requireAuth } from '../middleware/auth';
import { optStr } from '../db/params';
import { queryRows, execQuery } from '../db/helpers';
import { normalizeEmail } from '../utils/email';

const rateLimit = { max: 10, timeWindow: '1 minute' };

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

export async function authRoutes(app: FastifyInstance): Promise<void> {
  app.post('/register', registerOpts, async (request, reply) => {
    const { email, phone, password, name, city } = request.body as {
      email?: string;
      phone?: string;
      password: string;
      name: string;
      city?: string;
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

    await execQuery(driver,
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
    return reply.send({ success: true, data: rows[0] });
  });

  app.put('/me', { preHandler: requireAuth }, async (request, reply) => {
    const { name, city, level, avatar_url } = request.body as { name?: string; city?: string; level?: string; avatar_url?: string };
    const driver = await getDriver();
    const now = Date.now();
    await execQuery(driver,
      `UPDATE users SET name = COALESCE($name, name), city = COALESCE($city, city),
       level = COALESCE($level, level), avatar_url = COALESCE($avatar_url, avatar_url),
       updated_at = $now WHERE id = $id;`,
      { $name: optStr(name), $city: optStr(city), $level: optStr(level), $avatar_url: optStr(avatar_url), $now: TypedValues.uint64(now), $id: TypedValues.utf8(request.user.id) }
    );
    return reply.send({ success: true, data: { updated: true } });
  });
}
