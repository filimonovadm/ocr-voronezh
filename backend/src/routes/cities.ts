import { FastifyInstance } from 'fastify';
import { getDriver } from '../db/client';
import { queryRows } from '../db/helpers';

export async function cityRoutes(app: FastifyInstance): Promise<void> {
  app.get('/', async (_request, reply) => {
    const driver = await getDriver();
    const rows = await queryRows(driver, 'SELECT id, name, timezone FROM cities WHERE is_active = true ORDER BY name ASC;');
    return reply.send({ success: true, data: { cities: rows } });
  });
}
