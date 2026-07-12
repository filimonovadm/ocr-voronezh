import { FastifyInstance } from 'fastify';
import { v4 as uuidv4 } from 'uuid';
import { TypedValues } from 'ydb-sdk';
import { getDriver } from '../db/client';
import { requireAuth, requireTrainerOrAdmin, optionalAuth, JwtPayload } from '../middleware/auth';
import { queryRows, execQuery } from '../db/helpers';
import { optStr } from '../db/params';

export async function scheduleRoutes(app: FastifyInstance): Promise<void> {
  app.get('/', { preHandler: optionalAuth }, async (request, reply) => {
    const { city, date, discipline, trainer_id, difficulty, type, has_spots, page = 1, limit = 50 } =
      request.query as { city?: string; date?: string; discipline?: string; trainer_id?: string; difficulty?: string; type?: string; has_spots?: string; page?: number; limit?: number };

    const driver = await getDriver();

    let resolvedTrainerId = trainer_id;
    if (trainer_id === 'me') {
      const caller = request.user as JwtPayload | undefined;
      if (caller?.id) {
        const trainerRows = await queryRows(driver,
          'SELECT id FROM trainers WHERE user_id = $uid LIMIT 1;',
          { $uid: TypedValues.utf8(caller.id) }
        );
        resolvedTrainerId = trainerRows.length > 0 ? String(trainerRows[0].id) : undefined;
      } else {
        resolvedTrainerId = undefined;
      }
    }

    let dayStart: number | undefined;
    let dayEnd: number | undefined;
    if (date) {
      const d = new Date(date);
      d.setHours(0, 0, 0, 0);
      dayStart = d.getTime();
      d.setHours(23, 59, 59, 999);
      dayEnd = d.getTime();
    }

    const rows = await queryRows(driver,
      `SELECT s.id, s.type, s.discipline, s.difficulty, s.title, s.description,
              s.start_time, s.duration_minutes, s.capacity, s.spots_taken, s.city, s.price, s.status,
              t.id AS trainer_id, t.name AS trainer_name, t.photo_url AS trainer_photo, t.rating AS trainer_rating,
              v.id AS venue_id, v.name AS venue_name, v.address AS venue_address
       FROM sessions AS s
       LEFT JOIN trainers AS t ON t.id = s.trainer_id
       LEFT JOIN venues AS v ON v.id = s.venue_id
       WHERE s.status = "active"
       ORDER BY s.start_time ASC
       LIMIT 200;`
    );

    let filtered = rows;
    if (city) filtered = filtered.filter((r) => String(r.city) === city);
    if (discipline) filtered = filtered.filter((r) => String(r.discipline) === discipline);
    if (resolvedTrainerId) filtered = filtered.filter((r) => String(r.trainer_id) === resolvedTrainerId);
    if (difficulty) filtered = filtered.filter((r) => String(r.difficulty) === difficulty);
    if (type) filtered = filtered.filter((r) => String(r.type) === type);
    if (has_spots === 'true') filtered = filtered.filter((r) => Number(r.spots_taken) < Number(r.capacity));
    if (dayStart && dayEnd) {
      filtered = filtered.filter((r) => { const t = Number(r.start_time); return t >= dayStart! && t <= dayEnd!; });
    }

    const offset = (Number(page) - 1) * Number(limit);
    const paginated = filtered.slice(offset, offset + Number(limit));
    return reply.send({ success: true, data: { sessions: paginated, total: filtered.length } });
  });

  app.get('/:id', { preHandler: optionalAuth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const caller = request.user as JwtPayload | undefined;
    const driver = await getDriver();
    const rows = await queryRows(driver,
      `SELECT s.*, t.name AS trainer_name, t.photo_url AS trainer_photo, t.bio AS trainer_bio, t.rating AS trainer_rating,
              v.name AS venue_name, v.address AS venue_address, v.lat, v.lng
       FROM sessions AS s
       LEFT JOIN trainers AS t ON t.id = s.trainer_id
       LEFT JOIN venues AS v ON v.id = s.venue_id
       WHERE s.id = $id LIMIT 1;`,
      { $id: TypedValues.utf8(id) }
    );
    if (!rows.length) return reply.status(404).send({ success: false, error: 'Session not found' });
    const session = rows[0] as Record<string, unknown>;
    if (caller?.id) {
      const bookingRows = await queryRows(driver,
        `SELECT id FROM bookings WHERE session_id = $sid AND user_id = $uid AND family_member_id IS NULL AND status = 'booked' LIMIT 1;`,
        { $sid: TypedValues.utf8(id), $uid: TypedValues.utf8(caller.id) }
      );
      session.is_user_booked = bookingRows.length > 0;
      session.user_booking_id = bookingRows.length > 0 ? String(bookingRows[0].id) : null;
    }
    return reply.send({ success: true, data: session });
  });

  app.post('/', { preHandler: requireTrainerOrAdmin }, async (request, reply) => {
    const caller = request.user as JwtPayload;
    const b = request.body as Record<string, unknown>;
    const { type, discipline, difficulty, venue_id, title, description, start_time, duration_minutes, capacity, city, price } = b;

    if ([type, discipline, difficulty, venue_id, title, start_time, duration_minutes, capacity, city, price].some(v => v === undefined || v === null)) {
      return reply.status(400).send({ success: false, error: 'Missing required fields' });
    }

    const driver = await getDriver();

    let resolvedTrainerId: string;
    if (b.trainer_id && typeof b.trainer_id === 'string') {
      resolvedTrainerId = b.trainer_id;
    } else {
      const trainerRows = await queryRows(driver,
        'SELECT id FROM trainers WHERE user_id = $uid LIMIT 1;',
        { $uid: TypedValues.utf8(caller.id) }
      );
      resolvedTrainerId = trainerRows.length > 0 ? String(trainerRows[0].id) : caller.id;
    }

    const recurrenceRaw = b.recurrence as { type: string; days: number[] } | undefined;
    const recurrenceEndDateRaw = b.recurrence_end_date as string | undefined;

    const now = Date.now();
    const baseStartTime = Number(start_time);

    if (recurrenceRaw && recurrenceEndDateRaw && recurrenceRaw.type === 'weekly' && recurrenceRaw.days?.length > 0) {
      const endDate = new Date(recurrenceEndDateRaw);
      endDate.setHours(23, 59, 59, 999);
      const recurrenceId = uuidv4();
      const recurrenceRule = JSON.stringify(recurrenceRaw);

      const startTimes: number[] = [];
      const cursor = new Date(baseStartTime);
      const timeOfDayMs = cursor.getHours() * 3600000 + cursor.getMinutes() * 60000 + cursor.getSeconds() * 1000;

      const iterDate = new Date(baseStartTime);
      iterDate.setHours(0, 0, 0, 0);
      const endDay = new Date(endDate);
      endDay.setHours(0, 0, 0, 0);

      while (iterDate <= endDay) {
        // getDay() returns 0=Sun…6=Sat; convert to ISO weekday 0=Mon…6=Sun
        const jsDay = iterDate.getDay();
        const isoDay = jsDay === 0 ? 6 : jsDay - 1;
        if (recurrenceRaw.days.includes(isoDay)) {
          startTimes.push(iterDate.getTime() + timeOfDayMs);
        }
        iterDate.setDate(iterDate.getDate() + 1);
      }

      if (startTimes.length === 0) {
        return reply.status(400).send({ success: false, error: 'No matching dates in the given range' });
      }

      const createdIds: string[] = [];
      for (const st of startTimes) {
        const id = uuidv4();
        createdIds.push(id);
        await execQuery(driver,
          `UPSERT INTO sessions (id, type, discipline, difficulty, trainer_id, venue_id, title, description,
           start_time, duration_minutes, capacity, spots_taken, city, price, status, created_at,
           recurrence_id, recurrence_rule)
           VALUES ($id, $type, $discipline, $difficulty, $trainer_id, $venue_id, $title, $description,
           $start_time, $duration_minutes, $capacity, $spots_taken, $city, $price, $status, $created_at,
           $recurrence_id, $recurrence_rule);`,
          {
            $id: TypedValues.utf8(id),
            $type: TypedValues.utf8(String(type)),
            $discipline: TypedValues.utf8(String(discipline)),
            $difficulty: TypedValues.utf8(String(difficulty)),
            $trainer_id: TypedValues.utf8(resolvedTrainerId),
            $venue_id: TypedValues.utf8(String(venue_id)),
            $title: TypedValues.utf8(String(title)),
            $description: optStr(description != null ? String(description) : undefined),
            $start_time: TypedValues.uint64(st),
            $duration_minutes: TypedValues.uint32(Number(duration_minutes)),
            $capacity: TypedValues.uint32(Number(capacity)),
            $spots_taken: TypedValues.uint32(0),
            $city: TypedValues.utf8(String(city)),
            $price: TypedValues.uint64(Number(price)),
            $status: TypedValues.utf8('active'),
            $created_at: TypedValues.uint64(now),
            $recurrence_id: TypedValues.utf8(recurrenceId),
            $recurrence_rule: TypedValues.utf8(recurrenceRule),
          }
        );
      }
      return reply.status(201).send({ success: true, data: { ids: createdIds, recurrence_id: recurrenceId, count: createdIds.length } });
    }

    const id = uuidv4();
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
        $trainer_id: TypedValues.utf8(resolvedTrainerId),
        $venue_id: TypedValues.utf8(String(venue_id)),
        $title: TypedValues.utf8(String(title)),
        $description: optStr(description != null ? String(description) : undefined),
        $start_time: TypedValues.uint64(baseStartTime),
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

  app.delete('/:id', { preHandler: requireTrainerOrAdmin }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const { scope } = request.query as { scope?: string };
    const caller = request.user as JwtPayload;
    const driver = await getDriver();

    const sessionRows = await queryRows(driver,
      'SELECT trainer_id, recurrence_id FROM sessions WHERE id = $id LIMIT 1;',
      { $id: TypedValues.utf8(id) }
    );
    if (!sessionRows.length) return reply.status(404).send({ success: false, error: 'Session not found' });

    const trainerRows = await queryRows(driver,
      'SELECT id FROM trainers WHERE user_id = $uid LIMIT 1;',
      { $uid: TypedValues.utf8(caller.id) }
    );
    const callerTrainerId = trainerRows.length > 0 ? String(trainerRows[0].id) : caller.id;
    const sessionTrainerId = String(sessionRows[0].trainer_id);
    const isOwner = sessionTrainerId === callerTrainerId || sessionTrainerId === caller.id;
    const isAdmin = caller.role === 'admin';

    if (!isOwner && !isAdmin) {
      return reply.status(403).send({ success: false, error: 'Forbidden' });
    }

    const recurrenceId = sessionRows[0].recurrence_id ? String(sessionRows[0].recurrence_id) : null;

    if (scope === 'series' && recurrenceId) {
      const seriesRows = await queryRows(driver,
        `SELECT id FROM sessions WHERE recurrence_id = $rid AND status = "active";`,
        { $rid: TypedValues.utf8(recurrenceId) }
      );
      for (const row of seriesRows) {
        await execQuery(driver,
          `UPDATE sessions SET status = "cancelled" WHERE id = $sid;`,
          { $sid: TypedValues.utf8(String(row.id)) }
        );
      }
      return reply.send({ success: true, data: { cancelled: seriesRows.length } });
    }

    await execQuery(driver,
      `UPDATE sessions SET status = "cancelled" WHERE id = $id;`,
      { $id: TypedValues.utf8(id) }
    );
    return reply.send({ success: true, data: { cancelled: 1 } });
  });

  app.get('/:id/participants', { preHandler: requireAuth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const caller = request.user as JwtPayload;
    const driver = await getDriver();

    const sessionRows = await queryRows(driver,
      'SELECT trainer_id FROM sessions WHERE id = $id LIMIT 1;',
      { $id: TypedValues.utf8(id) }
    );
    if (!sessionRows.length) return reply.status(404).send({ success: false, error: 'Session not found' });

    const trainerRows = await queryRows(driver,
      'SELECT id FROM trainers WHERE user_id = $uid LIMIT 1;',
      { $uid: TypedValues.utf8(caller.id) }
    );
    const callerTrainerId = trainerRows.length > 0 ? String(trainerRows[0].id) : caller.id;
    const sessionTrainerId = String(sessionRows[0].trainer_id);
    const isOwner = sessionTrainerId === callerTrainerId || sessionTrainerId === caller.id;
    const isAdmin = caller.role === 'admin';

    if (!isOwner && !isAdmin) {
      return reply.status(403).send({ success: false, error: 'Forbidden' });
    }

    const rows = await queryRows(driver,
      `SELECT u.id AS user_id, u.name AS user_name, u.email AS user_email,
              b.id AS booking_id, b.guest_name, b.guest_phone, b.created_at AS booked_at, b.status
       FROM bookings AS b
       LEFT JOIN users AS u ON u.id = b.user_id
       WHERE b.session_id = $sid AND b.status = "booked"
       ORDER BY b.created_at ASC LIMIT 100;`,
      { $sid: TypedValues.utf8(id) }
    );
    const participants = rows.map((r) => ({
      bookingId: r.booking_id ? String(r.booking_id) : null,
      userId: r.user_id ? String(r.user_id) : null,
      name: r.user_name ? String(r.user_name) : (r.guest_name ? String(r.guest_name) : 'Гость'),
      email: r.user_email ? String(r.user_email) : (r.guest_phone ? String(r.guest_phone) : '—'),
      status: r.status ? String(r.status) : 'booked',
      bookedAt: r.booked_at ? String(r.booked_at) : null,
    }));
    return reply.send({ success: true, data: { participants } });
  });
}
