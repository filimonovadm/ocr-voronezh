import { FastifyInstance } from 'fastify';
import { v4 as uuidv4 } from 'uuid';
import bcrypt from 'bcryptjs';
import { TypedValues, Ydb } from 'ydb-sdk';
import { getDriver } from '../db/client';
import { requireAdmin, requireAuth } from '../middleware/auth';
import { optStr } from '../db/params';
import { queryRows, execQuery } from '../db/helpers';
import { normalizeEmail } from '../utils/email';

// User search is filtered in memory (same pattern as schedule.ts GET /), so the scan must stay bounded.
const MAX_USER_SCAN = 500;
const DEFAULT_USER_LIMIT = 100;

// Bulk reassign is capped so one request cannot exhaust the serverless container.
const MAX_REASSIGN_SESSIONS = 2000;

const stringArraySchema = {
  type: 'array',
  maxItems: 20,
  items: { type: 'string', maxLength: 100 },
};

const trainerFromUserOpts = {
  preHandler: requireAdmin,
  schema: {
    body: {
      type: 'object',
      required: ['user_id', 'city'],
      additionalProperties: false,
      properties: {
        user_id: { type: 'string', minLength: 1, maxLength: 64 },
        name: { type: 'string', minLength: 1, maxLength: 100 },
        city: { type: 'string', minLength: 1, maxLength: 100 },
        bio: { type: 'string', maxLength: 4000 },
        specializations: stringArraySchema,
        titles: stringArraySchema,
        photo_url: { type: 'string', maxLength: 500 },
      },
    },
  },
};

const trainerRelinkOpts = {
  preHandler: requireAdmin,
  schema: {
    body: {
      type: 'object',
      required: ['user_id'],
      additionalProperties: false,
      properties: {
        user_id: { type: 'string', minLength: 1, maxLength: 64 },
        demote_previous: { type: 'boolean' },
        rename_user: { type: 'boolean' },
      },
    },
  },
};

const sessionTrainerOpts = {
  preHandler: requireAdmin,
  schema: {
    body: {
      type: 'object',
      required: ['trainer_id'],
      additionalProperties: false,
      properties: {
        trainer_id: { type: 'string', minLength: 1, maxLength: 64 },
        scope: { type: 'string', enum: ['single', 'series'] },
      },
    },
  },
};

const reassignTrainerOpts = {
  preHandler: requireAdmin,
  schema: {
    body: {
      type: 'object',
      required: ['from_trainer_id', 'to_trainer_id'],
      additionalProperties: false,
      properties: {
        from_trainer_id: { type: 'string', minLength: 1, maxLength: 64 },
        to_trainer_id: { type: 'string', minLength: 1, maxLength: 64 },
        only_upcoming: { type: 'boolean' },
        include_cancelled: { type: 'boolean' },
      },
    },
  },
};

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

  app.get('/trainers', { preHandler: requireAdmin }, async (request, reply) => {
    const driver = await getDriver();
    const rows = await queryRows(driver,
      `SELECT t.id, t.user_id, t.name, t.bio, t.city, t.specializations, t.titles, t.photo_url,
              t.rating, t.reviews_count, t.is_active, t.created_at,
              u.email
       FROM trainers AS t
       LEFT JOIN users AS u ON u.id = t.user_id
       ORDER BY t.created_at DESC LIMIT 200;`
    );
    return reply.send({ success: true, data: { trainers: rows } });
  });

  app.post('/trainers', { preHandler: requireAdmin }, async (request, reply) => {
    const { email, password, name, city, bio, specializations, titles, photo_url } = request.body as Record<string, unknown>;
    if (!email || !password || !name || !city) {
      return reply.status(400).send({ success: false, error: 'email, password, name and city are required' });
    }
    const normalizedEmail = normalizeEmail(String(email));
    if (!normalizedEmail) {
      return reply.status(400).send({ success: false, error: 'email, password, name and city are required' });
    }
    const driver = await getDriver();

    const existing = await queryRows(driver, 'SELECT id FROM users WHERE email = $email LIMIT 1;', {
      $email: TypedValues.utf8(normalizedEmail),
    });
    if (existing.length > 0) {
      return reply.status(409).send({ success: false, error: 'User with this email already exists' });
    }

    const userId = uuidv4();
    const trainerId = uuidv4();
    const now = Date.now();
    const passwordHash = await bcrypt.hash(String(password), 10);
    const fullName = String(name);

    await execQuery(driver,
      `UPSERT INTO users (id, email, phone, password_hash, name, city, level, avatar_url, role, created_at, updated_at)
       VALUES ($id, $email, $phone, $password_hash, $name, $city, $level, $avatar_url, $role, $created_at, $updated_at);`,
      {
        $id: TypedValues.utf8(userId),
        $email: optStr(normalizedEmail),
        $phone: optStr(undefined),
        $password_hash: TypedValues.utf8(passwordHash),
        $name: TypedValues.utf8(fullName),
        $city: optStr(city != null ? String(city) : undefined),
        $level: TypedValues.utf8('beginner'),
        $avatar_url: optStr(undefined),
        $role: TypedValues.utf8('trainer'),
        $created_at: TypedValues.uint64(now),
        $updated_at: TypedValues.uint64(now),
      }
    );

    await execQuery(driver,
      `UPSERT INTO trainers (id, user_id, name, bio, city, specializations, titles, photo_url, rating, reviews_count, is_active, created_at)
       VALUES ($id, $uid, $name, $bio, $city, $specs, $titles, $photo, $rating, $cnt, $active, $now);`,
      {
        $id: TypedValues.utf8(trainerId),
        $uid: TypedValues.utf8(userId),
        $name: TypedValues.utf8(fullName),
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

    return reply.status(201).send({ success: true, data: { id: trainerId, userId, email: normalizedEmail } });
  });

  app.post('/trainers/from-user', trainerFromUserOpts, async (request, reply) => {
    const { user_id, name, city, bio, specializations, titles, photo_url } = request.body as {
      user_id: string;
      name?: string;
      city: string;
      bio?: string;
      specializations?: string[];
      titles?: string[];
      photo_url?: string;
    };
    const driver = await getDriver();

    const userRows = await queryRows(driver,
      'SELECT id, email, name, role FROM users WHERE id = $id LIMIT 1;',
      { $id: TypedValues.utf8(user_id) }
    );
    if (!userRows.length) return reply.status(404).send({ success: false, error: 'User not found' });

    const user = userRows[0];
    const currentRole = String(user.role);
    const fullName = name != null ? String(name) : String(user.name);
    const now = Date.now();

    const profileRows = await queryRows(driver,
      'SELECT id, is_active FROM trainers WHERE user_id = $uid LIMIT 10;',
      { $uid: TypedValues.utf8(user_id) }
    );
    const activeProfile = profileRows.find((row) => row.is_active === true);
    if (activeProfile) {
      return reply.status(409).send({
        success: false,
        error: 'Trainer profile already exists for this user',
        data: { trainer_id: String(activeProfile.id) },
      });
    }

    const inactiveProfile = profileRows.length > 0 ? profileRows[0] : null;
    const trainerId = inactiveProfile ? String(inactiveProfile.id) : uuidv4();

    if (inactiveProfile) {
      await execQuery(driver,
        `UPDATE trainers SET
           is_active = true,
           name = $name,
           city = $city,
           bio = COALESCE($bio, bio),
           specializations = COALESCE($specs, specializations),
           titles = COALESCE($titles, titles),
           photo_url = COALESCE($photo, photo_url)
         WHERE id = $id;`,
        {
          $id: TypedValues.utf8(trainerId),
          $name: TypedValues.utf8(fullName),
          $city: TypedValues.utf8(String(city)),
          $bio: optStr(bio != null ? String(bio) : undefined),
          $specs: specializations != null
            ? TypedValues.json(JSON.stringify(specializations))
            : optStr(undefined),
          $titles: titles != null
            ? TypedValues.json(JSON.stringify(titles))
            : optStr(undefined),
          $photo: optStr(photo_url != null ? String(photo_url) : undefined),
        }
      );
    } else {
      await execQuery(driver,
        `UPSERT INTO trainers (id, user_id, name, bio, city, specializations, titles, photo_url, rating, reviews_count, is_active, created_at)
         VALUES ($id, $uid, $name, $bio, $city, $specs, $titles, $photo, $rating, $cnt, $active, $now);`,
        {
          $id: TypedValues.utf8(trainerId),
          $uid: TypedValues.utf8(user_id),
          $name: TypedValues.utf8(fullName),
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
    }

    const effectiveRole = currentRole === 'admin' ? 'admin' : 'trainer';
    if (effectiveRole !== currentRole) {
      await execQuery(driver,
        'UPDATE users SET role = $role, updated_at = $now WHERE id = $id;',
        {
          $role: TypedValues.utf8(effectiveRole),
          $now: TypedValues.uint64(now),
          $id: TypedValues.utf8(user_id),
        }
      );
    }

    return reply.status(201).send({
      success: true,
      data: {
        id: trainerId,
        user_id,
        email: user.email != null ? String(user.email) : null,
        role: effectiveRole,
        reactivated: inactiveProfile !== null,
      },
    });
  });

  app.patch('/trainers/:id/user', trainerRelinkOpts, async (request, reply) => {
    const { id } = request.params as { id: string };
    const { user_id, demote_previous, rename_user } = request.body as {
      user_id: string;
      demote_previous?: boolean;
      rename_user?: boolean;
    };
    const driver = await getDriver();

    const trainerRows = await queryRows(driver,
      'SELECT id, user_id, name FROM trainers WHERE id = $id LIMIT 1;',
      { $id: TypedValues.utf8(id) }
    );
    if (!trainerRows.length) return reply.status(404).send({ success: false, error: 'Trainer not found' });

    const trainer = trainerRows[0];
    const trainerName = String(trainer.name);
    const previousUserId = trainer.user_id != null ? String(trainer.user_id) : '';

    const userRows = await queryRows(driver,
      'SELECT id, role FROM users WHERE id = $id LIMIT 1;',
      { $id: TypedValues.utf8(user_id) }
    );
    if (!userRows.length) return reply.status(404).send({ success: false, error: 'User not found' });

    const targetRole = String(userRows[0].role);

    const linkedRows = await queryRows(driver,
      'SELECT id FROM trainers WHERE user_id = $uid AND is_active = true LIMIT 10;',
      { $uid: TypedValues.utf8(user_id) }
    );
    const conflicting = linkedRows.find((row) => String(row.id) !== id);
    if (conflicting) {
      return reply.status(409).send({
        success: false,
        error: 'User is already linked to another trainer profile',
        data: { trainer_id: String(conflicting.id) },
      });
    }

    if (previousUserId === user_id) {
      return reply.send({
        success: true,
        data: { id, user_id, previous_user_id: user_id, changed: false, demoted: false, renamed: false },
      });
    }

    const now = Date.now();

    await execQuery(driver, 'UPDATE trainers SET user_id = $uid WHERE id = $id;', {
      $uid: TypedValues.utf8(user_id),
      $id: TypedValues.utf8(id),
    });

    if (targetRole !== 'admin' && targetRole !== 'trainer') {
      await execQuery(driver, 'UPDATE users SET role = $role, updated_at = $now WHERE id = $id;', {
        $role: TypedValues.utf8('trainer'),
        $now: TypedValues.uint64(now),
        $id: TypedValues.utf8(user_id),
      });
    }

    const renamed = rename_user !== false;
    if (renamed) {
      await execQuery(driver, 'UPDATE users SET name = $name, updated_at = $now WHERE id = $id;', {
        $name: TypedValues.utf8(trainerName),
        $now: TypedValues.uint64(now),
        $id: TypedValues.utf8(user_id),
      });
    }

    let demoted = false;
    if (demote_previous !== false && previousUserId.length > 0) {
      const previousRows = await queryRows(driver,
        'SELECT id, role FROM users WHERE id = $id LIMIT 1;',
        { $id: TypedValues.utf8(previousUserId) }
      );
      const previousRole = previousRows.length > 0 ? String(previousRows[0].role) : null;
      if (previousRole !== null && previousRole !== 'admin') {
        const stillLinked = await queryRows(driver,
          'SELECT id FROM trainers WHERE user_id = $uid AND is_active = true LIMIT 1;',
          { $uid: TypedValues.utf8(previousUserId) }
        );
        if (!stillLinked.length) {
          await execQuery(driver, 'UPDATE users SET role = $role, updated_at = $now WHERE id = $id;', {
            $role: TypedValues.utf8('athlete'),
            $now: TypedValues.uint64(now),
            $id: TypedValues.utf8(previousUserId),
          });
          demoted = true;
        }
      }
    }

    const affectedRows = await queryRows(driver,
      'SELECT COUNT(*) AS cnt FROM sessions WHERE trainer_id = $id AND status = "active";',
      { $id: TypedValues.utf8(id) }
    );
    const affectedSessions = affectedRows.length > 0 ? Number(affectedRows[0].cnt) : 0;

    request.log.info({
      event: 'trainer_relinked',
      trainer_id: id,
      previous_user_id: previousUserId.length > 0 ? previousUserId : null,
      new_user_id: user_id,
      demoted,
      renamed,
      affected_sessions: affectedSessions,
    }, 'trainer profile relinked to another account');

    return reply.send({
      success: true,
      data: {
        id,
        user_id,
        previous_user_id: previousUserId,
        changed: true,
        demoted,
        renamed,
        affected_sessions: affectedSessions,
      },
    });
  });

  app.put('/trainers/:id', { preHandler: requireAdmin }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const { name, city, bio, specializations, titles, photo_url } = request.body as Record<string, unknown>;
    const driver = await getDriver();

    const existing = await queryRows(driver, 'SELECT id FROM trainers WHERE id = $id LIMIT 1;', {
      $id: TypedValues.utf8(id),
    });
    if (!existing.length) return reply.status(404).send({ success: false, error: 'Trainer not found' });

    await execQuery(driver,
      `UPDATE trainers SET
         name = COALESCE($name, name),
         city = COALESCE($city, city),
         bio = COALESCE($bio, bio),
         specializations = COALESCE($specs, specializations),
         titles = COALESCE($titles, titles),
         photo_url = COALESCE($photo, photo_url)
       WHERE id = $id;`,
      {
        $id: TypedValues.utf8(id),
        $name: optStr(name != null ? String(name) : undefined),
        $city: optStr(city != null ? String(city) : undefined),
        $bio: optStr(bio != null ? String(bio) : undefined),
        $specs: specializations != null
          ? TypedValues.json(JSON.stringify(specializations))
          : optStr(undefined),
        $titles: titles != null
          ? TypedValues.json(JSON.stringify(titles))
          : optStr(undefined),
        $photo: optStr(photo_url != null ? String(photo_url) : undefined),
      }
    );

    if (name) {
      const trainerRows = await queryRows(driver, 'SELECT user_id FROM trainers WHERE id = $id LIMIT 1;', {
        $id: TypedValues.utf8(id),
      });
      if (trainerRows.length && trainerRows[0].user_id) {
        await execQuery(driver,
          'UPDATE users SET name = $name, updated_at = $now WHERE id = $uid;',
          {
            $name: TypedValues.utf8(String(name)),
            $now: TypedValues.uint64(Date.now()),
            $uid: TypedValues.utf8(String(trainerRows[0].user_id)),
          }
        );
      }
    }

    return reply.send({ success: true, data: { updated: true } });
  });

  app.delete('/trainers/:id', { preHandler: requireAdmin }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const driver = await getDriver();

    const trainerRows = await queryRows(driver, 'SELECT id, user_id FROM trainers WHERE id = $id LIMIT 1;', {
      $id: TypedValues.utf8(id),
    });
    if (!trainerRows.length) return reply.status(404).send({ success: false, error: 'Trainer not found' });

    await execQuery(driver, 'UPDATE trainers SET is_active = false WHERE id = $id;', {
      $id: TypedValues.utf8(id),
    });

    if (trainerRows[0].user_id) {
      await execQuery(driver, 'UPDATE users SET role = $role WHERE id = $uid;', {
        $role: TypedValues.utf8('athlete'),
        $uid: TypedValues.utf8(String(trainerRows[0].user_id)),
      });
    }

    return reply.send({ success: true, data: { deleted: true } });
  });

  app.patch('/sessions/:id/trainer', sessionTrainerOpts, async (request, reply) => {
    const { id } = request.params as { id: string };
    const { trainer_id, scope } = request.body as { trainer_id: string; scope?: 'single' | 'series' };
    const driver = await getDriver();

    const sessionRows = await queryRows(driver,
      'SELECT id, recurrence_id FROM sessions WHERE id = $id LIMIT 1;',
      { $id: TypedValues.utf8(id) }
    );
    if (!sessionRows.length) return reply.status(404).send({ success: false, error: 'Session not found' });

    const trainerRows = await queryRows(driver, 'SELECT id FROM trainers WHERE id = $id LIMIT 1;', {
      $id: TypedValues.utf8(trainer_id),
    });
    if (!trainerRows.length) return reply.status(404).send({ success: false, error: 'Trainer not found' });

    const recurrenceId = sessionRows[0].recurrence_id ? String(sessionRows[0].recurrence_id) : null;

    if (scope === 'series' && recurrenceId) {
      const seriesRows = await queryRows(driver,
        'SELECT id FROM sessions WHERE recurrence_id = $rid;',
        { $rid: TypedValues.utf8(recurrenceId) }
      );
      await execQuery(driver, 'UPDATE sessions SET trainer_id = $tid WHERE recurrence_id = $rid;', {
        $tid: TypedValues.utf8(trainer_id),
        $rid: TypedValues.utf8(recurrenceId),
      });
      return reply.send({ success: true, data: { updated: seriesRows.length, scope: 'series' } });
    }

    await execQuery(driver, 'UPDATE sessions SET trainer_id = $tid WHERE id = $id;', {
      $tid: TypedValues.utf8(trainer_id),
      $id: TypedValues.utf8(id),
    });
    return reply.send({ success: true, data: { updated: 1, scope: 'single' } });
  });

  app.post('/sessions/reassign-trainer', reassignTrainerOpts, async (request, reply) => {
    const { from_trainer_id, to_trainer_id, only_upcoming, include_cancelled } = request.body as {
      from_trainer_id: string;
      to_trainer_id: string;
      only_upcoming?: boolean;
      include_cancelled?: boolean;
    };
    if (from_trainer_id === to_trainer_id) {
      return reply.status(400).send({ success: false, error: 'Trainers must differ' });
    }

    const driver = await getDriver();
    const [fromRows, toRows] = await Promise.all([
      queryRows(driver, 'SELECT id FROM trainers WHERE id = $id LIMIT 1;', { $id: TypedValues.utf8(from_trainer_id) }),
      queryRows(driver, 'SELECT id FROM trainers WHERE id = $id LIMIT 1;', { $id: TypedValues.utf8(to_trainer_id) }),
    ]);
    if (!fromRows.length || !toRows.length) {
      return reply.status(404).send({ success: false, error: 'Trainer not found' });
    }

    const onlyUpcoming = only_upcoming !== false;
    const now = Date.now();

    const conditions = ['trainer_id = $from'];
    if (onlyUpcoming) conditions.push('start_time >= $now');
    if (include_cancelled !== true) conditions.push('status = "active"');
    const where = conditions.join(' AND ');

    const selectParams: Record<string, Ydb.ITypedValue> = { $from: TypedValues.utf8(from_trainer_id) };
    if (onlyUpcoming) selectParams.$now = TypedValues.uint64(now);

    const matchedRows = await queryRows(driver,
      `SELECT id FROM sessions WHERE ${where} LIMIT ${MAX_REASSIGN_SESSIONS};`,
      selectParams
    );

    const updateParams: Record<string, Ydb.ITypedValue> = { ...selectParams, $to: TypedValues.utf8(to_trainer_id) };
    await execQuery(driver, `UPDATE sessions SET trainer_id = $to WHERE ${where};`, updateParams);

    return reply.send({
      success: true,
      data: { updated: matchedRows.length, truncated: matchedRows.length >= MAX_REASSIGN_SESSIONS },
    });
  });

  app.get('/users', { preHandler: requireAdmin }, async (request, reply) => {
    const { search, role, limit, offset } = request.query as {
      search?: string;
      role?: string;
      limit?: string;
      offset?: string;
    };
    const driver = await getDriver();

    const parsedLimit = Number(limit);
    const pageSize = Number.isFinite(parsedLimit) && parsedLimit > 0
      ? Math.min(Math.floor(parsedLimit), MAX_USER_SCAN)
      : DEFAULT_USER_LIMIT;
    const parsedOffset = Number(offset);
    const skip = Number.isFinite(parsedOffset) && parsedOffset > 0 ? Math.floor(parsedOffset) : 0;

    const allowedRoles = ['admin', 'trainer', 'athlete'];
    const roleFilter = role && allowedRoles.includes(role) ? role : undefined;

    const fields = 'id, email, phone, name, city, role, oauth_provider, avatar_url, created_at';
    const rows = roleFilter
      ? await queryRows(driver,
          `SELECT ${fields} FROM users WHERE role = $role ORDER BY created_at DESC LIMIT ${MAX_USER_SCAN};`,
          { $role: TypedValues.utf8(roleFilter) }
        )
      : await queryRows(driver,
          `SELECT ${fields} FROM users ORDER BY created_at DESC LIMIT ${MAX_USER_SCAN};`
        );

    const query = search != null ? String(search).trim().toLowerCase() : '';
    const matched = query.length > 0
      ? rows.filter((row) => {
          const email = row.email != null ? String(row.email).toLowerCase() : '';
          const name = row.name != null ? String(row.name).toLowerCase() : '';
          return email.includes(query) || name.includes(query);
        })
      : rows;

    return reply.send({
      success: true,
      data: { users: matched.slice(skip, skip + pageSize), total: matched.length },
    });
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

    const allowed = ['admin', 'trainer', 'athlete'];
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

    const [userCountRows, sessionsTodayRows, bookingsTodayRows, recentBookingRows] = await Promise.all([
      queryRows(driver, 'SELECT COUNT(*) AS cnt FROM users;'),
      queryRows(driver, 'SELECT COUNT(*) AS cnt FROM sessions WHERE start_time >= $ts AND status = "active";', { $ts: ts }),
      queryRows(driver, 'SELECT COUNT(*) AS cnt FROM bookings WHERE created_at >= $ts;', { $ts: ts }),
      queryRows(driver,
        `SELECT b.id, b.status, b.created_at,
                s.title AS session_title, s.start_time AS session_start
         FROM bookings AS b
         LEFT JOIN sessions AS s ON s.id = b.session_id
         ORDER BY b.created_at DESC LIMIT 5;`
      ),
    ]);

    const recentBookings = recentBookingRows.map((b) => ({
      id: b.id,
      status: b.status,
      session: b.session_title ? {
        title: b.session_title,
        startsAt: b.session_start,
      } : null,
    }));

    return reply.send({ success: true, data: {
      totalUsers: Number(userCountRows[0]?.cnt ?? 0),
      sessionsToday: Number(sessionsTodayRows[0]?.cnt ?? 0),
      bookingsToday: Number(bookingsTodayRows[0]?.cnt ?? 0),
      recentBookings,
    }});
  });
}
