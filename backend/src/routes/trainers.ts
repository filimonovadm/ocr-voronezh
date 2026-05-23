import { FastifyInstance } from 'fastify';
import { v4 as uuidv4 } from 'uuid';
import { TypedValues, TypedData } from 'ydb-sdk';
import { getDriver } from '../db/client';
import { requireAuth } from '../middleware/auth';
import { queryRows, execQuery, normalizeRows } from '../db/helpers';

export async function trainerRoutes(app: FastifyInstance): Promise<void> {
  app.get('/', async (request, reply) => {
    const { city, specialization } = request.query as { city?: string; specialization?: string };
    const driver = await getDriver();
    const rows = await queryRows(driver,
      'SELECT id, name, bio, city, specializations, titles, photo_url, rating, reviews_count FROM trainers WHERE is_active = true ORDER BY rating DESC LIMIT 100;'
    );
    let filtered = rows;
    if (city) filtered = filtered.filter((r) => String(r.city) === city);
    if (specialization) {
      filtered = filtered.filter((r) => {
        try { const specs = JSON.parse(String(r.specializations)) as string[]; return specs.includes(specialization); } catch { return false; }
      });
    }
    return reply.send({ success: true, data: { trainers: filtered } });
  });

  app.get('/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const driver = await getDriver();
    const rows = await queryRows(driver, 'SELECT * FROM trainers WHERE id = $id LIMIT 1;', { $id: TypedValues.utf8(id) });
    if (!rows.length) return reply.status(404).send({ success: false, error: 'Trainer not found' });

    const [reviewRows, upcomingSessions] = await Promise.all([
      queryRows(driver,
        `SELECT tr.id, tr.rating, tr.comment, tr.created_at, u.name AS user_name
         FROM trainer_reviews AS tr LEFT JOIN users AS u ON u.id = tr.user_id
         WHERE tr.trainer_id = $id ORDER BY tr.created_at DESC LIMIT 10;`,
        { $id: TypedValues.utf8(id) }
      ),
      queryRows(driver,
        `SELECT id, title, discipline, difficulty, start_time, duration_minutes, capacity, spots_taken, price, city
         FROM sessions WHERE trainer_id = $id AND start_time > $now AND status = "active"
         ORDER BY start_time ASC LIMIT 5;`,
        { $id: TypedValues.utf8(id), $now: TypedValues.uint64(Date.now()) }
      ),
    ]);

    return reply.send({ success: true, data: { trainer: rows[0], reviews: reviewRows, upcoming_sessions: upcomingSessions } });
  });

  app.get('/:id/reviews', async (request, reply) => {
    const { id } = request.params as { id: string };
    const driver = await getDriver();
    const rows = await queryRows(driver,
      `SELECT tr.id, tr.rating, tr.comment, tr.created_at, u.name AS user_name
       FROM trainer_reviews AS tr LEFT JOIN users AS u ON u.id = tr.user_id
       WHERE tr.trainer_id = $id ORDER BY tr.created_at DESC LIMIT 20;`,
      { $id: TypedValues.utf8(id) }
    );
    return reply.send({ success: true, data: { reviews: rows } });
  });

  app.get('/:id/sessions', async (request, reply) => {
    const { id } = request.params as { id: string };
    const driver = await getDriver();
    const rows = await queryRows(driver,
      `SELECT id, title, discipline, difficulty, start_time, duration_minutes, capacity, spots_taken, price, city
       FROM sessions WHERE trainer_id = $id AND start_time > $now AND status = "active"
       ORDER BY start_time ASC LIMIT 10;`,
      { $id: TypedValues.utf8(id), $now: TypedValues.uint64(Date.now()) }
    );
    return reply.send({ success: true, data: { sessions: rows } });
  });

  app.post('/:id/reviews', { preHandler: requireAuth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const { rating, comment } = request.body as { rating: number; comment?: string };
    if (!rating || rating < 1 || rating > 5) return reply.status(400).send({ success: false, error: 'rating 1-5 required' });

    const driver = await getDriver();
    const reviewId = uuidv4();
    const now = Date.now();

    await execQuery(driver,
      `UPSERT INTO trainer_reviews (id, trainer_id, user_id, rating, comment, created_at)
       VALUES ($id, $trainer_id, $user_id, $rating, $comment, $created_at);`,
      {
        $id: TypedValues.utf8(reviewId),
        $trainer_id: TypedValues.utf8(id),
        $user_id: TypedValues.utf8(request.user.id),
        $rating: TypedValues.uint32(Math.round(rating)),
        $comment: comment ? TypedValues.utf8(comment) : TypedValues.optional(TypedValues.utf8('')),
        $created_at: TypedValues.uint64(now),
      }
    );

    const statsRows = await driver.tableClient.withSession(async (session) => {
      const r = await session.executeQuery(
        'SELECT COUNT(*) AS cnt, AVG(CAST(rating AS Double)) AS avg_rating FROM trainer_reviews WHERE trainer_id = $id;',
        { $id: TypedValues.utf8(id) }
      );
      const rs = r.resultSets[0];
      if (!rs) return [] as Record<string, unknown>[];
      return normalizeRows(TypedData.createNativeObjects(rs) as Record<string, unknown>[]);
    });
    const stats = statsRows[0] ?? {};

    await execQuery(driver,
      'UPDATE trainers SET reviews_count = $cnt, rating = $avg WHERE id = $id;',
      { $cnt: TypedValues.uint32(Number(stats.cnt ?? 0)), $avg: TypedValues.double(Number(stats.avg_rating ?? 0)), $id: TypedValues.utf8(id) }
    );

    return reply.status(201).send({ success: true, data: { id: reviewId } });
  });
}
