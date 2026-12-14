import { FastifyInstance } from 'fastify';
import { v4 as uuidv4 } from 'uuid';
import { TypedValues, Ydb } from 'ydb-sdk';
import { getDriver } from '../db/client';
import { optionalAuth, JwtPayload } from '../middleware/auth';
import { requireActor, loadActor, canManageSession, Actor } from '../middleware/authz';
import { queryRows, execQuery } from '../db/helpers';
import { promoteOldestWaitlisted } from '../db/waitlist';
import { optStr } from '../db/params';

const SESSION_TYPES = ['running', 'functional', 'ocr', 'yoga', 'stretching', 'strength', 'trail', 'other'];
const DIFFICULTIES = ['light', 'medium', 'hard'];

const EDITABLE_SESSION_FIELDS = [
  'title',
  'description',
  'type',
  'discipline',
  'difficulty',
  'venue_id',
  'city',
  'start_time',
  'duration_minutes',
  'capacity',
  'price',
] as const;

type EditableSessionField = (typeof EDITABLE_SESSION_FIELDS)[number];

function sessionFieldValue(field: EditableSessionField, value: unknown): Ydb.ITypedValue {
  switch (field) {
    case 'description':
      return optStr(value != null ? String(value) : undefined);
    case 'start_time':
    case 'price':
      return TypedValues.uint64(Number(value));
    case 'duration_minutes':
    case 'capacity':
      return TypedValues.uint32(Number(value));
    default:
      return TypedValues.utf8(String(value));
  }
}

const patchSessionSchema = {
  querystring: {
    type: 'object',
    properties: { scope: { type: 'string', enum: ['single', 'series'] } },
  },
  body: {
    type: 'object',
    additionalProperties: false,
    minProperties: 1,
    properties: {
      title: { type: 'string', minLength: 3, maxLength: 200 },
      description: { type: ['string', 'null'], maxLength: 4000 },
      type: { type: 'string', enum: SESSION_TYPES },
      discipline: { type: 'string', minLength: 1, maxLength: 100 },
      difficulty: { type: 'string', enum: DIFFICULTIES },
      venue_id: { type: 'string', minLength: 1, maxLength: 100 },
      city: { type: 'string', minLength: 1, maxLength: 100 },
      start_time: { type: 'integer', minimum: 1 },
      duration_minutes: { type: 'integer', minimum: 15, maximum: 360 },
      capacity: { type: 'integer', minimum: 1, maximum: 200 },
      price: { type: 'integer', minimum: 0 },
    },
  },
};

export async function scheduleRoutes(app: FastifyInstance): Promise<void> {
  app.get('/', { preHandler: optionalAuth }, async (request, reply) => {
    const { city, date, discipline, trainer_id, difficulty, type, has_spots, page = 1, limit = 50 } =
      request.query as { city?: string; date?: string; discipline?: string; trainer_id?: string; difficulty?: string; type?: string; has_spots?: string; page?: number; limit?: number };

    const driver = await getDriver();

    let trainerIdFilter: string[] | undefined;
    if (trainer_id === 'me') {
      const caller = request.user as JwtPayload | undefined;
      const actor = caller?.id ? await loadActor(caller.id, String(caller.role)) : null;
      trainerIdFilter = actor ? [...actor.trainerIds, actor.userId] : [];
    } else if (trainer_id) {
      trainerIdFilter = [trainer_id];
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

    // The LIMIT below is applied before the JS filters, and past sessions are never
    // purged - without this bounded window they permanently crowd out future ones.
    const historyWindowMs = 31 * 24 * 60 * 60 * 1000;
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const from = dayStart ?? todayStart.getTime() - historyWindowMs;

    const rows = await queryRows(driver,
      `SELECT s.id, s.type, s.discipline, s.difficulty, s.title, s.description,
              s.start_time, s.duration_minutes, s.capacity, s.spots_taken, s.city, s.price, s.status,
              t.id AS trainer_id, t.name AS trainer_name, t.photo_url AS trainer_photo, t.rating AS trainer_rating,
              v.id AS venue_id, v.name AS venue_name, v.address AS venue_address
       FROM sessions AS s
       LEFT JOIN trainers AS t ON t.id = s.trainer_id
       LEFT JOIN venues AS v ON v.id = s.venue_id
       WHERE s.status = "active" AND s.start_time >= $from
       ORDER BY s.start_time ASC
       LIMIT 2000;`,
      { $from: TypedValues.uint64(from) }
    );

    let filtered = rows;
    if (city) filtered = filtered.filter((r) => String(r.city) === city);
    if (discipline) filtered = filtered.filter((r) => String(r.discipline) === discipline);
    if (trainerIdFilter) filtered = filtered.filter((r) => trainerIdFilter!.includes(String(r.trainer_id)));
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
    session.can_manage = false;

    const waitlistRows = await queryRows(driver,
      `SELECT COUNT(*) AS cnt FROM bookings WHERE session_id = $sid AND status = "waitlisted";`,
      { $sid: TypedValues.utf8(id) }
    );
    session.waitlist_count = waitlistRows.length ? Number(waitlistRows[0].cnt) || 0 : 0;

    if (caller?.id) {
      const [bookingRows, actor] = await Promise.all([
        queryRows(driver,
          `SELECT id FROM bookings WHERE session_id = $sid AND user_id = $uid AND family_member_id IS NULL AND status = 'booked' LIMIT 1;`,
          { $sid: TypedValues.utf8(id), $uid: TypedValues.utf8(caller.id) }
        ),
        loadActor(caller.id, String(caller.role)),
      ]);
      session.is_user_booked = bookingRows.length > 0;
      session.user_booking_id = bookingRows.length > 0 ? String(bookingRows[0].id) : null;
      session.can_manage =
        actor !== null &&
        (actor.role === 'trainer' || actor.role === 'admin') &&
        canManageSession(actor, String(session.trainer_id)).ok;
    }
    return reply.send({ success: true, data: session });
  });

  app.post('/', { preHandler: requireActor(['trainer', 'admin']) }, async (request, reply) => {
    const actor = request.actor as Actor;
    const b = request.body as Record<string, unknown>;
    const { type, discipline, difficulty, venue_id, title, description, start_time, duration_minutes, capacity, city, price } = b;

    if ([type, discipline, difficulty, venue_id, title, start_time, duration_minutes, capacity, city, price].some(v => v === undefined || v === null)) {
      return reply.status(400).send({ success: false, error: 'Missing required fields' });
    }

    const driver = await getDriver();

    let resolvedTrainerId: string;
    if (actor.role === 'admin' && typeof b.trainer_id === 'string' && b.trainer_id.length > 0) {
      resolvedTrainerId = b.trainer_id;
    } else if (actor.primaryTrainerId !== null) {
      resolvedTrainerId = actor.primaryTrainerId;
    } else {
      return reply.status(403).send({
        success: false,
        code: 'TRAINER_PROFILE_NOT_LINKED',
        error: 'Ваш аккаунт не привязан к профилю тренера. Обратитесь к администратору.',
      });
    }

    const trainerExists = await queryRows(driver,
      'SELECT id FROM trainers WHERE id = $id LIMIT 1;',
      { $id: TypedValues.utf8(resolvedTrainerId) }
    );
    if (!trainerExists.length) {
      return reply.status(400).send({ success: false, code: 'TRAINER_NOT_FOUND', error: 'Тренер не найден' });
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
      const valuesClauses: string[] = [];
      const params: Record<string, Ydb.ITypedValue> = {};
      for (let i = 0; i < startTimes.length; i++) {
        const id = uuidv4();
        createdIds.push(id);
        valuesClauses.push(
          `($id_${i}, $type_${i}, $discipline_${i}, $difficulty_${i}, $trainer_id_${i}, $venue_id_${i}, $title_${i}, $description_${i},
           $start_time_${i}, $duration_minutes_${i}, $capacity_${i}, $spots_taken_${i}, $city_${i}, $price_${i}, $status_${i}, $created_at_${i},
           $recurrence_id_${i}, $recurrence_rule_${i})`
        );
        params[`$id_${i}`] = TypedValues.utf8(id);
        params[`$type_${i}`] = TypedValues.utf8(String(type));
        params[`$discipline_${i}`] = TypedValues.utf8(String(discipline));
        params[`$difficulty_${i}`] = TypedValues.utf8(String(difficulty));
        params[`$trainer_id_${i}`] = TypedValues.utf8(resolvedTrainerId);
        params[`$venue_id_${i}`] = TypedValues.utf8(String(venue_id));
        params[`$title_${i}`] = TypedValues.utf8(String(title));
        params[`$description_${i}`] = optStr(description != null ? String(description) : undefined);
        params[`$start_time_${i}`] = TypedValues.uint64(startTimes[i]);
        params[`$duration_minutes_${i}`] = TypedValues.uint32(Number(duration_minutes));
        params[`$capacity_${i}`] = TypedValues.uint32(Number(capacity));
        params[`$spots_taken_${i}`] = TypedValues.uint32(0);
        params[`$city_${i}`] = TypedValues.utf8(String(city));
        params[`$price_${i}`] = TypedValues.uint64(Number(price));
        params[`$status_${i}`] = TypedValues.utf8('active');
        params[`$created_at_${i}`] = TypedValues.uint64(now);
        params[`$recurrence_id_${i}`] = TypedValues.utf8(recurrenceId);
        params[`$recurrence_rule_${i}`] = TypedValues.utf8(recurrenceRule);
      }
      await execQuery(driver,
        `UPSERT INTO sessions (id, type, discipline, difficulty, trainer_id, venue_id, title, description,
         start_time, duration_minutes, capacity, spots_taken, city, price, status, created_at,
         recurrence_id, recurrence_rule)
         VALUES ${valuesClauses.join(',\n         ')};`,
        params
      );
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

  app.patch('/:id', { preHandler: requireActor(['trainer', 'admin']), schema: patchSessionSchema }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const { scope } = request.query as { scope?: string };
    const actor = request.actor as Actor;
    const body = request.body as Record<string, unknown>;
    const driver = await getDriver();

    const sessionRows = await queryRows(driver,
      'SELECT trainer_id, recurrence_id FROM sessions WHERE id = $id LIMIT 1;',
      { $id: TypedValues.utf8(id) }
    );
    if (!sessionRows.length) {
      return reply.status(404).send({ success: false, code: 'SESSION_NOT_FOUND', error: 'Тренировка не найдена' });
    }

    const sessionTrainerId = String(sessionRows[0].trainer_id);
    const decision = canManageSession(actor, sessionTrainerId);
    if (!decision.ok) {
      request.log.warn({
        event: 'session_manage_denied',
        code: decision.code,
        route: 'PATCH /api/schedule/:id',
        session_id: id,
        session_trainer_id: sessionTrainerId,
        caller_user_id: actor.userId,
        jwt_role: actor.jwtRole,
        db_role: actor.role,
        caller_trainer_ids: actor.trainerIds,
      }, 'session manage denied');
      return reply.status(decision.status).send({ success: false, code: decision.code, error: decision.error });
    }

    const updates = EDITABLE_SESSION_FIELDS.filter((field) => body[field] !== undefined);
    if (!updates.length) {
      return reply.status(400).send({ success: false, code: 'NO_FIELDS', error: 'Нечего изменять' });
    }

    if (updates.includes('venue_id')) {
      const venueRows = await queryRows(driver, 'SELECT id FROM venues WHERE id = $vid LIMIT 1;', {
        $vid: TypedValues.utf8(String(body.venue_id)),
      });
      if (!venueRows.length) {
        return reply.status(400).send({ success: false, code: 'VENUE_NOT_FOUND', error: 'Площадка не найдена' });
      }
    }

    const recurrenceId = sessionRows[0].recurrence_id ? String(sessionRows[0].recurrence_id) : null;
    const targets = scope === 'series' && recurrenceId
      ? await queryRows(driver,
          `SELECT id, capacity, spots_taken FROM sessions WHERE recurrence_id = $rid AND status = "active";`,
          { $rid: TypedValues.utf8(recurrenceId) }
        )
      : await queryRows(driver,
          'SELECT id, capacity, spots_taken FROM sessions WHERE id = $id LIMIT 1;',
          { $id: TypedValues.utf8(id) }
        );

    const newCapacity = updates.includes('capacity') ? Number(body.capacity) : null;
    if (newCapacity !== null) {
      const minCapacity = targets.reduce((max, row) => Math.max(max, Number(row.spots_taken)), 0);
      if (newCapacity < minCapacity) {
        return reply.status(409).send({
          success: false,
          code: 'CAPACITY_BELOW_BOOKED',
          error: `Нельзя установить лимит меньше числа записавшихся (${minCapacity})`,
          data: { min_capacity: minCapacity },
        });
      }
    }

    const setClause = updates.map((field) => `${field} = $${field}`).join(', ');
    const fieldParams: Record<string, Ydb.ITypedValue> = {};
    for (const field of updates) {
      fieldParams[`$${field}`] = sessionFieldValue(field, body[field]);
    }

    if (targets.length > 0) {
      const batchParams: Record<string, Ydb.ITypedValue> = {};
      const whereClauses: string[] = [];
      for (let i = 0; i < targets.length; i++) {
        const paramName = `$tid_${i}`;
        batchParams[paramName] = TypedValues.utf8(String(targets[i].id));
        whereClauses.push(paramName);
      }
      Object.assign(batchParams, fieldParams);
      await execQuery(driver,
        `UPDATE sessions SET ${setClause} WHERE id IN (${whereClauses.join(', ')});`,
        batchParams
      );
    }

    let promoted = 0;
    if (newCapacity !== null) {
      // Looks redundant, but is not: promoteOldestWaitlisted full-scans `bookings` per
      // session (no secondary index on session_id), so N calls cost N scans. Measured
      // 71s for a 365-session series; this pre-filter collapses it to one scan.
      const candidates = targets.filter((row) => newCapacity - Number(row.spots_taken) > 0);
      if (candidates.length > 0) {
        const waitlistParams: Record<string, Ydb.ITypedValue> = {};
        const waitlistClauses: string[] = [];
        for (let i = 0; i < candidates.length; i++) {
          const paramName = `$wid_${i}`;
          waitlistParams[paramName] = TypedValues.utf8(String(candidates[i].id));
          waitlistClauses.push(paramName);
        }
        const waitlistRows = await queryRows(driver,
          `SELECT DISTINCT session_id FROM bookings
           WHERE session_id IN (${waitlistClauses.join(', ')}) AND status = "waitlisted";`,
          waitlistParams
        );
        const sessionsWithWaitlist = new Set(waitlistRows.map((row) => String(row.session_id)));
        for (const row of candidates) {
          if (!sessionsWithWaitlist.has(String(row.id))) continue;
          const freedSpots = newCapacity - Number(row.spots_taken);
          promoted += await promoteOldestWaitlisted(driver, String(row.id), freedSpots);
        }
      }
    }

    return reply.send({ success: true, data: { updated: targets.length, promoted } });
  });

  app.delete('/:id', { preHandler: requireActor(['trainer', 'admin']) }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const { scope } = request.query as { scope?: string };
    const actor = request.actor as Actor;
    const driver = await getDriver();

    const sessionRows = await queryRows(driver,
      'SELECT trainer_id, recurrence_id FROM sessions WHERE id = $id LIMIT 1;',
      { $id: TypedValues.utf8(id) }
    );
    if (!sessionRows.length) {
      return reply.status(404).send({ success: false, code: 'SESSION_NOT_FOUND', error: 'Тренировка не найдена' });
    }

    const sessionTrainerId = String(sessionRows[0].trainer_id);
    const decision = canManageSession(actor, sessionTrainerId);
    if (!decision.ok) {
      request.log.warn({
        event: 'session_manage_denied',
        code: decision.code,
        route: 'DELETE /api/schedule/:id',
        session_id: id,
        session_trainer_id: sessionTrainerId,
        caller_user_id: actor.userId,
        jwt_role: actor.jwtRole,
        db_role: actor.role,
        caller_trainer_ids: actor.trainerIds,
      }, 'session manage denied');
      return reply.status(decision.status).send({ success: false, code: decision.code, error: decision.error });
    }

    const recurrenceId = sessionRows[0].recurrence_id ? String(sessionRows[0].recurrence_id) : null;

    let sessionIds = [id];
    if (scope === 'series' && recurrenceId) {
      const seriesRows = await queryRows(driver,
        `SELECT id FROM sessions WHERE recurrence_id = $rid AND status = "active";`,
        { $rid: TypedValues.utf8(recurrenceId) }
      );
      sessionIds = seriesRows.map((row) => String(row.id));
    }
    if (sessionIds.length === 0) {
      return reply.send({ success: true, data: { cancelled: 0, bookings_cancelled: 0 } });
    }

    const cancelParams: Record<string, Ydb.ITypedValue> = {};
    const idRefs: string[] = [];
    for (let i = 0; i < sessionIds.length; i++) {
      const paramName = `$cid_${i}`;
      cancelParams[paramName] = TypedValues.utf8(sessionIds[i]);
      idRefs.push(paramName);
    }

    const affected = await queryRows(driver,
      `SELECT COUNT(*) AS cnt FROM bookings
       WHERE session_id IN (${idRefs.join(', ')}) AND (status = "booked" OR status = "waitlisted");`,
      cancelParams
    );
    await execQuery(driver,
      `UPDATE sessions SET status = "cancelled", cancelled_at = $now WHERE id IN (${idRefs.join(', ')});
       UPDATE bookings SET status = "cancelled"
       WHERE session_id IN (${idRefs.join(', ')}) AND (status = "booked" OR status = "waitlisted");`,
      { ...cancelParams, $now: TypedValues.uint64(Date.now()) }
    );
    const bookingsCancelled = Number(affected[0]?.cnt ?? 0);
    request.log.info({
      event: 'session_cancelled',
      session_ids: sessionIds.length,
      bookings_cancelled: bookingsCancelled,
      caller_user_id: actor.userId,
    }, 'session cancelled');
    return reply.send({ success: true, data: { cancelled: sessionIds.length, bookings_cancelled: bookingsCancelled } });
  });

  app.get('/:id/participants', { preHandler: requireActor(['trainer', 'admin']) }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const actor = request.actor as Actor;
    const driver = await getDriver();

    const sessionRows = await queryRows(driver,
      'SELECT trainer_id FROM sessions WHERE id = $id LIMIT 1;',
      { $id: TypedValues.utf8(id) }
    );
    if (!sessionRows.length) {
      return reply.status(404).send({ success: false, code: 'SESSION_NOT_FOUND', error: 'Тренировка не найдена' });
    }

    const sessionTrainerId = String(sessionRows[0].trainer_id);
    const decision = canManageSession(actor, sessionTrainerId);
    if (!decision.ok) {
      request.log.warn({
        event: 'session_manage_denied',
        code: decision.code,
        route: 'GET /api/schedule/:id/participants',
        session_id: id,
        session_trainer_id: sessionTrainerId,
        caller_user_id: actor.userId,
        jwt_role: actor.jwtRole,
        db_role: actor.role,
        caller_trainer_ids: actor.trainerIds,
      }, 'session manage denied');
      return reply.status(decision.status).send({ success: false, code: decision.code, error: decision.error });
    }

    const rows = await queryRows(driver,
      `SELECT u.id AS user_id, u.name AS user_name, u.email AS user_email, u.phone AS user_phone,
              bk.name AS booker_name, bk.email AS booker_email, bk.phone AS booker_phone,
              fm.full_name AS member_name,
              b.id AS booking_id, b.guest_name, b.guest_phone, b.created_at AS booked_at, b.status,
              b.booker_user_id AS booker_user_id
       FROM bookings AS b
       LEFT JOIN users AS u ON u.id = b.user_id
       LEFT JOIN users AS bk ON bk.id = b.booker_user_id
       LEFT JOIN family_members AS fm ON fm.id = b.family_member_id
       WHERE b.session_id = $sid AND b.status = "booked"
       ORDER BY b.created_at ASC LIMIT 100;`,
      { $sid: TypedValues.utf8(id) }
    );
    const str = (v: unknown): string | null => (v != null && String(v) !== '' ? String(v) : null);
    const participants = rows.map((r) => {
      const memberName = str(r.member_name);
      const guestName = str(r.guest_name);
      // Запись ребёнка/родственника: контакт — тот, кто записал (родитель).
      const viaBooker = !!memberName && !!str(r.booker_user_id);
      const email = viaBooker ? str(r.booker_email) : str(r.user_email);
      const phone = (viaBooker ? str(r.booker_phone) : str(r.user_phone)) ?? str(r.guest_phone);
      return {
        bookingId: str(r.booking_id),
        userId: str(r.user_id),
        name: memberName ?? str(r.user_name) ?? guestName ?? 'Гость',
        contactName: viaBooker ? str(r.booker_name) : null,
        email: email ?? '—',
        phone,
        status: str(r.status) ?? 'booked',
        bookedAt: str(r.booked_at),
      };
    });
    return reply.send({ success: true, data: { participants } });
  });
}
