import { FastifyInstance, FastifyRequest } from 'fastify';
import { v4 as uuidv4 } from 'uuid';
import { TypedValues, TypedData, Types } from 'ydb-sdk';
import { getDriver } from '../db/client';
import { requireAuth } from '../middleware/auth';

import { queryRows, execQuery, normalizeRows } from '../db/helpers';
import { optStr } from '../db/params';
import {
  ConsentAcceptance,
  contextFromRequest,
  findMissingRequiredConsent,
  insertConsentRows,
  isConsentEnforced,
  phoneSubjectKey,
  resolveConsentEvents,
} from '../services/consents';

async function tryAuth(request: FastifyRequest): Promise<{ id: string; email: string; role: string } | null> {
  try {
    const xAuthToken = request.headers['x-auth-token'];
    const bearerToken = request.headers['authorization'];
    const token =
      (xAuthToken && typeof xAuthToken === 'string' ? xAuthToken : null) ??
      (bearerToken && typeof bearerToken === 'string' && bearerToken.startsWith('Bearer ')
        ? bearerToken.slice(7)
        : null);
    if (!token) return null;
    return request.server.jwt.verify<{ id: string; email: string; role: string }>(token);
  } catch {
    return null;
  }
}

export async function bookingRoutes(app: FastifyInstance): Promise<void> {
  app.post('/', {
    config: { rateLimit: { max: 15, timeWindow: '1 minute' } },
    schema: {
      body: {
        type: 'object',
        required: ['session_id'],
        properties: {
          session_id: { type: 'string', maxLength: 36 },
          for_user_id: { type: ['string', 'null'], maxLength: 36 },
          family_member_id: { type: ['string', 'null'], maxLength: 36 },
          guest_name: { type: ['string', 'null'], maxLength: 100 },
          guest_phone: { type: ['string', 'null'], maxLength: 32 },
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
    const { session_id, for_user_id, family_member_id, guest_name, guest_phone, consents } = request.body as {
      session_id: string;
      for_user_id?: string;
      family_member_id?: string;
      guest_name?: string;
      guest_phone?: string;
      consents?: ConsentAcceptance[] | null;
    };
    if (!session_id) return reply.status(400).send({ success: false, error: 'session_id required' });

    const authUser = await tryAuth(request);
    const isGuest = !authUser;

    if (isGuest) {
      if (!guest_name || !guest_phone) {
        return reply.status(400).send({ success: false, error: 'guest_name and guest_phone required for unauthenticated booking' });
      }
    }

    const driver = await getDriver();
    const bookingId = uuidv4();

    // Consent recording for guest bookings: a separate, non-transactional query, written BEFORE
    // any booking logic. Deliberately NOT folded into the withSession block below that does the
    // read-modify-write over sessions.spots_taken — that block has a known pre-existing oversell
    // race (see AGENTS.md Security Notes) and widening its window is out of scope here.
    if (isGuest) {
      const now = Date.now();
      const consentContext = contextFromRequest(request, null, 'guest', 'web_guest_booking', bookingId);
      const resolvedConsents = resolveConsentEvents(consents, () => phoneSubjectKey(guest_phone!), consentContext, now);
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
      await insertConsentRows(driver, resolvedConsents.rows);
    }
    const booker_id = isGuest ? `guest:${bookingId}` : authUser.id;
    const target_user_id = isGuest ? booker_id : (for_user_id || authUser.id);

    const sessionRows = await queryRows(driver,
      'SELECT id, capacity, spots_taken, status, price FROM sessions WHERE id = $id LIMIT 1;',
      { $id: TypedValues.utf8(session_id) }
    );

    if (!sessionRows.length) return reply.status(404).send({ success: false, error: 'Session not found' });
    const sess = sessionRows[0];
    if (String(sess.status) !== 'active') return reply.status(400).send({ success: false, error: 'Session is not active' });

    if (!isGuest && for_user_id && for_user_id !== authUser.id && family_member_id) {
      const famRows = await queryRows(driver,
        'SELECT id FROM family_members WHERE owner_user_id = $owner AND member_user_id = $member AND id = $fmid LIMIT 1;',
        { $owner: TypedValues.utf8(authUser.id), $member: TypedValues.utf8(for_user_id), $fmid: TypedValues.utf8(family_member_id) }
      );
      if (!famRows.length) return reply.status(403).send({ success: false, error: 'Not authorized to book for this user' });
    } else if (!isGuest && for_user_id && for_user_id !== authUser.id) {
      const famRows = await queryRows(driver,
        'SELECT member_user_id FROM family_members WHERE owner_user_id = $owner AND member_user_id = $member LIMIT 1;',
        { $owner: TypedValues.utf8(authUser.id), $member: TypedValues.utf8(for_user_id) }
      );
      if (!famRows.length) return reply.status(403).send({ success: false, error: 'Not authorized to book for this user' });
    } else if (!isGuest && family_member_id) {
      const fmRows = await queryRows(driver,
        'SELECT id FROM family_members WHERE id = $fmid AND owner_user_id = $uid LIMIT 1;',
        { $fmid: TypedValues.utf8(family_member_id), $uid: TypedValues.utf8(authUser.id) }
      );
      if (!fmRows.length) return reply.status(403).send({ success: false, error: 'Not authorized to book for this family member' });

      const dupFam = await queryRows(driver,
        'SELECT id FROM bookings WHERE session_id = $sid AND family_member_id = $fmid AND status != "cancelled" LIMIT 1;',
        { $sid: TypedValues.utf8(session_id), $fmid: TypedValues.utf8(family_member_id) }
      );
      if (dupFam.length) return reply.status(409).send({ success: false, error: 'Already booked' });
    } else if (!isGuest) {
      const existingRows = await queryRows(driver,
        'SELECT id FROM bookings WHERE session_id = $sid AND user_id = $uid AND family_member_id IS NULL AND status != "cancelled" LIMIT 1;',
        { $sid: TypedValues.utf8(session_id), $uid: TypedValues.utf8(target_user_id) }
      );
      if (existingRows.length) return reply.status(409).send({ success: false, error: 'Already booked' });
    } else {
      const dupGuest = await queryRows(driver,
        'SELECT id FROM bookings WHERE session_id = $sid AND guest_phone = $phone AND status != "cancelled" LIMIT 1;',
        { $sid: TypedValues.utf8(session_id), $phone: TypedValues.utf8(guest_phone!) }
      );
      if (dupGuest.length) return reply.status(409).send({ success: false, error: 'Already booked' });
    }

    const isWaitlist = Number(sess.spots_taken) >= Number(sess.capacity);
    const now = Date.now();
    const status = isWaitlist ? 'waitlisted' : 'booked';

    await driver.tableClient.withSession(async (session) => {
      await session.executeQuery(
        `UPSERT INTO bookings (id, user_id, session_id, booker_user_id, status, payment_id, rating, review, guest_name, guest_phone, family_member_id, created_at)
         VALUES ($id, $user_id, $session_id, $booker_id, $status, NULL, NULL, NULL, $guest_name, $guest_phone, $family_member_id, $created_at);`,
        {
          $id: TypedValues.utf8(bookingId),
          $user_id: TypedValues.utf8(target_user_id),
          $session_id: TypedValues.utf8(session_id),
          $booker_id: TypedValues.utf8(booker_id),
          $status: TypedValues.utf8(status),
          $guest_name: guest_name ? TypedValues.optional(TypedValues.utf8(guest_name)) : TypedValues.optionalNull(Types.UTF8),
          $guest_phone: guest_phone ? TypedValues.optional(TypedValues.utf8(guest_phone)) : TypedValues.optionalNull(Types.UTF8),
          $family_member_id: family_member_id ? TypedValues.optional(TypedValues.utf8(family_member_id)) : TypedValues.optionalNull(Types.UTF8),
          $created_at: TypedValues.uint64(now),
        }
      );
      if (!isWaitlist) {
        await session.executeQuery(
          'UPDATE sessions SET spots_taken = spots_taken + $one WHERE id = $id;',
          { $id: TypedValues.utf8(session_id), $one: TypedValues.uint32(1) }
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
    const wasConfirmed = String(booking.status) === 'booked';
    const sid = String(booking.session_id);

    await driver.tableClient.withSession(async (session) => {
      await session.executeQuery('UPDATE bookings SET status = "cancelled" WHERE id = $id;', { $id: TypedValues.utf8(id) });
      if (wasConfirmed) {
        await session.executeQuery('UPDATE sessions SET spots_taken = spots_taken - $one WHERE id = $sid AND spots_taken > 0;', { $sid: TypedValues.utf8(sid), $one: TypedValues.uint32(1) });
        const waitResult = await session.executeQuery(
          'SELECT id FROM bookings WHERE session_id = $sid AND status = "waitlisted" ORDER BY created_at ASC LIMIT 1;',
          { $sid: TypedValues.utf8(sid) }
        );
        const waitRs = waitResult.resultSets[0];
        const waitlist = waitRs ? normalizeRows(TypedData.createNativeObjects(waitRs) as Record<string, unknown>[]) : [];
        if (waitlist.length) {
          const promotedId = String(waitlist[0].id);
          await session.executeQuery('UPDATE bookings SET status = "booked" WHERE id = $wid;', { $wid: TypedValues.utf8(promotedId) });
          await session.executeQuery('UPDATE sessions SET spots_taken = spots_taken + $one WHERE id = $sid;', { $sid: TypedValues.utf8(sid), $one: TypedValues.uint32(1) });
        }
      }
    });

    return reply.send({ success: true, data: { cancelled: true } });
  });

  app.get('/my', { preHandler: requireAuth }, async (request, reply) => {
    const driver = await getDriver();
    const rows = await queryRows(driver,
      `SELECT b.id, b.status, b.rating, b.review, b.created_at, b.family_member_id,
              s.id AS session_id, s.status AS session_status, s.cancelled_at AS session_cancelled_at, s.title, s.start_time, s.duration_minutes, s.discipline, s.difficulty, s.city,
              t.name AS trainer_name, t.photo_url AS trainer_photo,
              v.name AS venue_name, v.address AS venue_address,
              fm.full_name AS family_member_name
       FROM bookings AS b
       LEFT JOIN sessions AS s ON s.id = b.session_id
       LEFT JOIN trainers AS t ON t.id = s.trainer_id
       LEFT JOIN venues AS v ON v.id = s.venue_id
       LEFT JOIN family_members AS fm ON fm.id = b.family_member_id
       WHERE b.booker_user_id = $uid
       ORDER BY s.start_time DESC
       LIMIT 100;`,
      { $uid: TypedValues.utf8(request.user.id) }
    );
    return reply.send({ success: true, data: { bookings: rows } });
  });

  app.post('/:id/rate', {
    preHandler: requireAuth,
    schema: {
      body: {
        type: 'object',
        required: ['rating'],
        properties: {
          rating: { type: 'number', minimum: 1, maximum: 5 },
          review: { type: ['string', 'null'], maxLength: 1000 },
        },
      },
    },
  }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const { rating, review } = request.body as { rating: number; review?: string };
    if (!rating || rating < 1 || rating > 5) return reply.status(400).send({ success: false, error: 'rating must be 1-5' });

    const driver = await getDriver();
    const rows = await queryRows(driver,
      'SELECT status FROM bookings WHERE id = $id AND booker_user_id = $uid LIMIT 1;',
      { $id: TypedValues.utf8(id), $uid: TypedValues.utf8(request.user.id) }
    );
    if (!rows.length) return reply.status(404).send({ success: false, error: 'Booking not found' });
    const bookingStatus = String(rows[0].status);
    if (bookingStatus !== 'booked' && bookingStatus !== 'completed') {
      return reply.status(400).send({ success: false, error: 'Only attended bookings can be rated' });
    }

    await execQuery(driver,
      'UPDATE bookings SET rating = $rating, review = $review, status = "completed" WHERE id = $id;',
      { $rating: TypedValues.uint8(Math.round(rating)), $review: optStr(review || null), $id: TypedValues.utf8(id) }
    );
    return reply.send({ success: true, data: { rated: true } });
  });
}
