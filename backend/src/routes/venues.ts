import { FastifyInstance } from 'fastify';
import { getDriver } from '../db/client';
import { queryRows } from '../db/helpers';

export async function venueRoutes(app: FastifyInstance): Promise<void> {
  app.get('/', async (request, reply) => {
    const { cityId } = request.query as { cityId?: string };
    const driver = await getDriver();

    const rows = await queryRows(
      driver,
      'SELECT id, name, city AS cityId, address, lat, lng FROM venues ORDER BY name ASC LIMIT 500;',
    );

    const result = cityId ? rows.filter((v) => String(v.cityId) === cityId) : rows;
    return reply.send(result);
  });
}
