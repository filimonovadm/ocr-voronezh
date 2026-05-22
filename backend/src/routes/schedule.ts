import { FastifyInstance } from 'fastify';
import { TypedValues } from 'ydb-sdk';
import { getDriver } from '../db/client';
import { requireAuth } from '../middleware/auth';
import { queryRows } from '../db/helpers';

export async function scheduleRoutes(app: FastifyInstance): Promise<void> {
  app.get('/', async (request, reply) => {
    const { city, date, discipline, trainer_id, difficulty, type, has_spots, page = 1, limit = 50 } =
      request.query as { city?: string; date?: string; discipline?: string; trainer_id?: string; difficulty?: string; type?: string; has_spots?: string; page?: number; limit?: number };

    const driver = await getDriver();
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
    if (trainer_id) filtered = filtered.filter((r) => String(r.trainer_id) === trainer_id);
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

  app.get('/:id', { preHandler: requireAuth }, async (request, reply) => {
    const { id } = request.params as { id: string };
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
    return reply.send({ success: true, data: rows[0] });
  });
}
