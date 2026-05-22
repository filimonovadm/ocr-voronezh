import { FastifyInstance } from 'fastify';
import { v4 as uuidv4 } from 'uuid';
import { TypedValues } from 'ydb-sdk';
import { getDriver } from '../db/client';
import { requireAdmin } from '../middleware/auth';
import { queryRows, execQuery } from '../db/helpers';
import { optStr } from '../db/params';

export async function newsRoutes(app: FastifyInstance): Promise<void> {
  app.get('/', async (request, reply) => {
    const { city, type, page = 1, limit = 20 } = request.query as { city?: string; type?: string; page?: number; limit?: number };
    const driver = await getDriver();
    const rows = await queryRows(driver, 'SELECT id, title, body, image_url, type, city, published_at FROM news ORDER BY published_at DESC LIMIT 100;');
    let filtered = rows;
    if (city) filtered = filtered.filter((r) => !r.city || String(r.city) === city);
    if (type) filtered = filtered.filter((r) => String(r.type) === type);
    const offset = (Number(page) - 1) * Number(limit);
    return reply.send({ success: true, data: { news: filtered.slice(offset, offset + Number(limit)), total: filtered.length } });
  });

  app.get('/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const driver = await getDriver();
    const rows = await queryRows(driver, 'SELECT * FROM news WHERE id = $id LIMIT 1;', { $id: TypedValues.utf8(id) });
    if (!rows.length) return reply.status(404).send({ success: false, error: 'News not found' });
    return reply.send({ success: true, data: rows[0] });
  });

  app.post('/', { preHandler: requireAdmin }, async (request, reply) => {
    const { title, body, image_url, type, city } = request.body as { title: string; body: string; image_url?: string; type: string; city?: string };
    if (!title || !body || !type) return reply.status(400).send({ success: false, error: 'title, body, type required' });

    const driver = await getDriver();
    const id = uuidv4();
    const now = Date.now();
    await execQuery(driver,
      `UPSERT INTO news (id, title, body, image_url, type, city, published_at, created_at)
       VALUES ($id, $title, $body, $image_url, $type, $city, $pub, $now);`,
      {
        $id: TypedValues.utf8(id),
        $title: TypedValues.utf8(title),
        $body: TypedValues.utf8(body),
        $image_url: optStr(image_url),
        $type: TypedValues.utf8(type),
        $city: optStr(city),
        $pub: TypedValues.uint64(now),
        $now: TypedValues.uint64(now),
      }
    );
    return reply.status(201).send({ success: true, data: { id } });
  });
}
