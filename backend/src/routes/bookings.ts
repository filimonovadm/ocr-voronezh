import { FastifyInstance } from 'fastify';
import { v4 as uuidv4 } from 'uuid';
import { TypedValues, TypedData } from 'ydb-sdk';
import { getDriver } from '../db/client';
import { requireAuth } from '../middleware/auth';
import { queryRows, execQuery, normalizeRows } from '../db/helpers';

export async function bookingRoutes(app: FastifyInstance): Promise<void> {
  app.post('/', { preHandler: requireAuth }, async (request, reply) => {
    const { session_id, for_user_id } = request.body as { session_id: string; for_user_id?: string };
    if (!session_id) return reply.status(400).send({ success: false, error: 'session_id required' });

    const driver = await getDriver();
    const { id: booker_id } = request.user;
    const target_user_id = for_user_id || booker_id;

    const sessionRows = await queryRows(driver,
      'SELECT id, capacity, spots_taken, status, price FROM sessions WHERE id = $id LIMIT 1;',
      { $id: TypedValues.utf8(session_id) }
    );

    if (!sessionRows.length) return reply.status(404).send({ success: false, error: 'Session not found' });
    const sess = sessionRows[0];
    if (String(sess.status) !== 'active') return reply.status(400).send({ success: false, error: 'Session is not active' });

    const existingRows = await queryRows(driver,
      'SELECT id FROM bookings WHERE session_id = $sid AND user_id = $uid AND status != "cancelled" LIMIT 1;',
      { $sid: TypedValues.utf8(session_id), $uid: TypedValues.utf8(target_user_id) }
    );
    if (existingRows.length) return reply.status(409).send({ success: false, error: 'Already booked' });

    const isWaitlist = Number(sess.spots_taken) >= Number(sess.capacity);
    const bookingId = uuidv4();
    const now = Date.now();
    const status = isWaitlist ? 'waitlisted' : 'confirmed';

    await driver.tableClient.withSession(async (session) => {
      await session.executeQuery(
        `UPSERT INTO bookings (id, user_id, session_id, booker_user_id, status, payment_id, rating, review, created_at)
         VALUES ($id, $user_id, $session_id, $booker_id, $status, NULL, NULL, NULL, $created_at);`,
        { $id: TypedValues.utf8(bookingId), $user_id: TypedValues.utf8(target_user_id), $session_id: TypedValues.utf8(session_id), $booker_id: TypedValues.utf8(booker_id), $status: TypedValues.utf8(status), $created_at: TypedValues.uint64(now) }
      );
      if (!isWaitlist) {
        await session.executeQuery(
          'UPDATE sessions SET spots_taken = spots_taken + 1 WHERE id = $id;',
          { $id: TypedValues.utf8(session_id) }
        );
      }
    });

    return reply.status(201).send({ success: true, data: { id: bookingId, status } });
  });

  app.delete('/:id', { preHandler: requireAuth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const driver = await getDriver();
    const { id: user_id } = request.user;

    const rows = await queryRows(driver,
      'SELECT id, session_id, status FROM bookings WHERE id = $id AND booker_user_id = $uid LIMIT 1;',
      { $id: TypedValues.utf8(id), $uid: TypedValues.utf8(user_id) }
    );
    if (!rows.length) return reply.status(404).send({ success: false, error: 'Booking not found' });

    const booking = rows[0];
    const wasConfirmed = String(booking.status) === 'confirmed';
    const sid = String(booking.session_id);

    await driver.tableClient.withSession(async (session) => {
      await session.executeQuery('UPDATE bookings SET status = "cancelled" WHERE id = $id;', { $id: TypedValues.utf8(id) });
      if (wasConfirmed) {
        await session.executeQuery('UPDATE sessions SET spots_taken = spots_taken - 1 WHERE id = $sid AND spots_taken > 0;', { $sid: TypedValues.utf8(sid) });
        const waitResult = await session.executeQuery(
          'SELECT id FROM bookings WHERE session_id = $sid AND status = "waitlisted" ORDER BY created_at ASC LIMIT 1;',
          { $sid: TypedValues.utf8(sid) }
        );
        const waitRs = waitResult.resultSets[0];
        const waitlist = waitRs ? normalizeRows(TypedData.createNativeObjects(waitRs) as Record<string, unknown>[]) : [];
        if (waitlist.length) {
          const promotedId = String(waitlist[0].id);
          await session.executeQuery('UPDATE bookings SET status = "confirmed" WHERE id = $wid;', { $wid: TypedValues.utf8(promotedId) });
          await session.executeQuery('UPDATE sessions SET spots_taken = spots_taken + 1 WHERE id = $sid;', { $sid: TypedValues.utf8(sid) });
        }
      }
    });

    return reply.send({ success: true, data: { cancelled: true } });
  });

  app.get('/my', { preHandler: requireAuth }, async (request, reply) => {
    const driver = await getDriver();
    const rows = await queryRows(driver,
      `SELECT b.id, b.status, b.rating, b.review, b.created_at,
              s.id AS session_id, s.title, s.start_time, s.duration_minutes, s.discipline, s.difficulty, s.city,
              t.name AS trainer_name, t.photo_url AS trainer_photo,
              v.name AS venue_name, v.address AS venue_address
       FROM bookings AS b
       LEFT JOIN sessions AS s ON s.id = b.session_id
       LEFT JOIN trainers AS t ON t.id = s.trainer_id
       LEFT JOIN venues AS v ON v.id = s.venue_id
       WHERE b.booker_user_id = $uid
       ORDER BY s.start_time DESC
       LIMIT 100;`,
      { $uid: TypedValues.utf8(request.user.id) }
    );
    return reply.send({ success: true, data: { bookings: rows } });
  });

  app.post('/:id/rate', { preHandler: requireAuth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const { rating, review } = request.body as { rating: number; review?: string };
    if (!rating || rating < 1 || rating > 5) return reply.status(400).send({ success: false, error: 'rating must be 1-5' });

    const driver = await getDriver();
    const rows = await queryRows(driver,
      'SELECT id FROM bookings WHERE id = $id AND booker_user_id = $uid LIMIT 1;',
      { $id: TypedValues.utf8(id), $uid: TypedValues.utf8(request.user.id) }
    );
    if (!rows.length) return reply.status(404).send({ success: false, error: 'Booking not found' });

    await execQuery(driver,
      'UPDATE bookings SET rating = $rating, review = $review, status = "completed" WHERE id = $id;',
      { $rating: TypedValues.uint32(Math.round(rating)), $review: review ? TypedValues.utf8(review) : TypedValues.optional(TypedValues.utf8('')), $id: TypedValues.utf8(id) }
    );
    return reply.send({ success: true, data: { rated: true } });
  });
}
