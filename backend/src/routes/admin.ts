import { FastifyInstance } from 'fastify';
import { v4 as uuidv4 } from 'uuid';
import { TypedValues } from 'ydb-sdk';
import { getDriver } from '../db/client';
import { requireAdmin, requireAuth } from '../middleware/auth';
import { optStr, optJson } from '../db/params';
import { queryRows, execQuery } from '../db/helpers';

export async function adminRoutes(app: FastifyInstance): Promise<void> {
  app.post('/sessions', { preHandler: requireAdmin }, async (request, reply) => {
    const b = request.body as Record<string, unknown>;
    const { type, discipline, difficulty, trainer_id, venue_id, title, description, start_time, duration_minutes, capacity, city, price } = b;
    const required = [type, discipline, difficulty, trainer_id, venue_id, title, start_time, duration_minutes, capacity, city, price];
    if (required.some((v) => v === undefined || v === null)) {
      return reply.status(400).send({ success: false, error: 'Missing required fields' });
    }
    const driver = await getDriver();
    const id = uuidv4();
    const now = Date.now();
    await execQuery(driver,
      `UPSERT INTO sessions (id, type, discipline, difficulty, trainer_id, venue_id, title, description,
       start_time, duration_minutes, capacity, spots_taken, city, price, status, created_at)
       VALUES ($id, $type, $discipline, $difficulty, $trainer_id, $venue_id, $title, $description,
       $start_time, $duration_minutes, $capacity, $spots_taken, $city, $price, $status, $created_at);`,
      {
        $id: TypedValues.utf8(id),
        $type: TypedValues.utf8(String(type)),
        $discipline: TypedValues.utf8(String(discipline)),
        $difficulty: TypedValues.utf8(String(difficulty)),
        $trainer_id: TypedValues.utf8(String(trainer_id)),
        $venue_id: TypedValues.utf8(String(venue_id)),
        $title: TypedValues.utf8(String(title)),
        $description: optStr(description != null ? String(description) : undefined),
        $start_time: TypedValues.uint64(Number(start_time)),
        $duration_minutes: TypedValues.uint32(Number(duration_minutes)),
        $capacity: TypedValues.uint32(Number(capacity)),
        $spots_taken: TypedValues.uint32(0),
        $city: TypedValues.utf8(String(city)),
        $price: TypedValues.uint64(Number(price)),
        $status: TypedValues.utf8('active'),
        $created_at: TypedValues.uint64(now),
      }
    );
    return reply.status(201).send({ success: true, data: { id } });
  });

  app.put('/sessions/:id', { preHandler: requireAdmin }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = request.body as Record<string, unknown>;
    const driver = await getDriver();
    const allowed = ['title', 'description', 'status', 'capacity', 'price', 'start_time'];
    const updates: Record<string, unknown> = {};
    for (const key of allowed) { if (body[key] !== undefined) updates[key] = body[key]; }
    if (!Object.keys(updates).length) return reply.status(400).send({ success: false, error: 'Nothing to update' });

    const setClauses = Object.keys(updates).map((k) => `${k} = $${k}`).join(', ');
    const params: Record<string, ReturnType<typeof TypedValues.utf8>> = { $id: TypedValues.utf8(id) };
    for (const [k, v] of Object.entries(updates)) {
      if (k === 'title' || k === 'description' || k === 'status') params[`$${k}`] = TypedValues.utf8(String(v));
      else params[`$${k}`] = TypedValues.uint64(Number(v)) as unknown as ReturnType<typeof TypedValues.utf8>;
    }
    await execQuery(driver, `UPDATE sessions SET ${setClauses} WHERE id = $id;`, params);
    return reply.send({ success: true, data: { updated: true } });
  });

  app.post('/trainers', { preHandler: requireAdmin }, async (request, reply) => {
    const { name, city, bio, specializations, titles, photo_url } = request.body as Record<string, unknown>;
    if (!name || !city) return reply.status(400).send({ success: false, error: 'name and city required' });
    const driver = await getDriver();
    const id = uuidv4();
    const now = Date.now();
    await execQuery(driver,
      `UPSERT INTO trainers (id, user_id, name, bio, city, specializations, titles, photo_url, rating, reviews_count, is_active, created_at)
       VALUES ($id, $uid, $name, $bio, $city, $specs, $titles, $photo, $rating, $cnt, $active, $now);`,
      {
        $id: TypedValues.utf8(id),
        $uid: TypedValues.utf8(id),
        $name: TypedValues.utf8(String(name)),
        $bio: optStr(bio != null ? String(bio) : undefined),
        $city: TypedValues.utf8(String(city)),
        $specs: TypedValues.json(JSON.stringify(specializations || [])),
        $titles: TypedValues.json(JSON.stringify(titles || [])),
        $photo: optStr(photo_url != null ? String(photo_url) : undefined),
        $rating: TypedValues.double(0.0),
        $cnt: TypedValues.uint32(0),
        $active: TypedValues.bool(true),
        $now: TypedValues.uint64(now),
      }
    );
    return reply.status(201).send({ success: true, data: { id } });
  });

  app.get('/users', { preHandler: requireAdmin }, async (request, reply) => {
    const driver = await getDriver();
    const rows = await queryRows(driver, 'SELECT id, email, phone, name, city, role, created_at FROM users ORDER BY created_at DESC LIMIT 100;');
    return reply.send({ success: true, data: { users: rows } });
  });

  app.post('/subscriptions', { preHandler: requireAdmin }, async (request, reply) => {
    const { user_id, type, name, level, balance, expires_at } = request.body as Record<string, unknown>;
    if (!user_id) return reply.status(400).send({ success: false, error: 'user_id required' });
    const driver = await getDriver();
    const id = uuidv4();
    const now = Date.now();
    await execQuery(driver,
      `UPSERT INTO subscriptions (id, user_id, type, name, level, status, balance, starts_at, expires_at, created_at)
       VALUES ($id, $uid, $type, $name, $level, $status, $balance, $starts, $expires, $now);`,
      {
        $id: TypedValues.utf8(id),
        $uid: TypedValues.utf8(String(user_id)),
        $type: TypedValues.utf8(String(type || 'monthly')),
        $name: TypedValues.utf8(String(name || 'Абонемент')),
        $level: TypedValues.utf8(String(level || 'standard')),
        $status: TypedValues.utf8('active'),
        $balance: TypedValues.uint32(Number(balance ?? 8)),
        $starts: TypedValues.uint64(now),
        $expires: TypedValues.uint64(Number(expires_at ?? now + 30 * 24 * 60 * 60 * 1000)),
        $now: TypedValues.uint64(now),
      }
    );
    return reply.status(201).send({ success: true, data: { id } });
  });

  app.patch('/users/:id/role', { preHandler: requireAdmin }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const { role } = request.body as { role?: string };

    const allowed = ['trainer', 'athlete'];
    if (!role || !allowed.includes(role)) {
      return reply.status(400).send({ success: false, error: `role must be one of: ${allowed.join(', ')}` });
    }

    const driver = await getDriver();
    const userRows = await queryRows(driver,
      'SELECT id, role FROM users WHERE id = $id LIMIT 1;',
      { $id: TypedValues.utf8(id) }
    );
    if (!userRows.length) return reply.status(404).send({ success: false, error: 'User not found' });

    const current = String(userRows[0].role);
    if (current === 'admin') {
      return reply.status(403).send({ success: false, error: 'Cannot change admin role' });
    }

    await execQuery(driver,
      'UPDATE users SET role = $role WHERE id = $id;',
      { $role: TypedValues.utf8(role), $id: TypedValues.utf8(id) }
    );
    return reply.send({ success: true, data: { id, role } });
  });

  app.get('/stats', { preHandler: requireAuth }, async (request, reply) => {
    const driver = await getDriver();
    const ts = TypedValues.uint64(new Date().setHours(0, 0, 0, 0));

    const [userCountRows, sessionsTodayRows, bookingsTodayRows] = await Promise.all([
      queryRows(driver, 'SELECT COUNT(*) AS cnt FROM users;'),
      queryRows(driver, 'SELECT COUNT(*) AS cnt FROM sessions WHERE start_time >= $ts AND status = "active";', { $ts: ts }),
      queryRows(driver, 'SELECT COUNT(*) AS cnt FROM bookings WHERE created_at >= $ts;', { $ts: ts }),
    ]);

    return reply.send({ success: true, data: {
      userCount: Number(userCountRows[0]?.cnt ?? 0),
      sessionsToday: Number(sessionsTodayRows[0]?.cnt ?? 0),
      bookingsToday: Number(bookingsTodayRows[0]?.cnt ?? 0),
    }});
  });
}
