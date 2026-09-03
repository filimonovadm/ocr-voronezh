import { FastifyInstance } from 'fastify';
import { TypedValues } from 'ydb-sdk';
import Long from 'long';
import { getDriver } from '../db/client';
import { executeQuery } from '../db/helpers';

const avatarGetOpts = {
  config: { rateLimit: { max: 240, timeWindow: '1 minute' } },
};

export async function userRoutes(app: FastifyInstance): Promise<void> {
  // Public: browsers cannot attach X-Auth-Token to an <img> src request.
  // User ids are UUIDs, so this endpoint is not practically enumerable.
  app.get('/:id/avatar', avatarGetOpts, async (request, reply) => {
    const { id } = request.params as { id: string };

    const driver = await getDriver();
    // Raw executeQuery (not queryRows) on purpose: queryRows/normalizeRows walks every
    // object field looking for Long-shaped values, which would shred a Buffer/Uint8Array
    // into a {0: byte, 1: byte, ...} object. The binary column must stay untouched.
    const resultSets = await executeQuery(driver,
      'SELECT mime, data, updated_at FROM user_avatars WHERE user_id = $id LIMIT 1;',
      { $id: TypedValues.utf8(id) }
    );
    const row = resultSets[0]?.[0];

    if (!row || row.data == null) {
      return reply.status(404).send({ success: false, error: 'Avatar not found' });
    }

    const updatedAt = Long.isLong(row.updated_at) ? row.updated_at.toString() : String(row.updated_at);
    const etag = `"${updatedAt}"`;

    reply.header('Cache-Control', 'public, max-age=31536000, immutable');
    reply.header('ETag', etag);

    if (request.headers['if-none-match'] === etag) {
      return reply.status(304).send();
    }

    const buffer: Buffer = Buffer.isBuffer(row.data) ? row.data : Buffer.from(row.data);
    reply.header('Content-Type', String(row.mime));
    return reply.send(buffer);
  });
}
