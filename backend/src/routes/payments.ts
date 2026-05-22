import { FastifyInstance } from 'fastify';
import { TypedValues } from 'ydb-sdk';
import { getDriver } from '../db/client';
import { requireAuth } from '../middleware/auth';
import { queryRows } from '../db/helpers';

export async function paymentRoutes(app: FastifyInstance): Promise<void> {
  app.get('/my', { preHandler: requireAuth }, async (request, reply) => {
    const driver = await getDriver();
    const rows = await queryRows(driver,
      'SELECT id, amount, currency, method, status, booking_id, created_at FROM payments WHERE user_id = $uid ORDER BY created_at DESC LIMIT 50;',
      { $uid: TypedValues.utf8(request.user.id) }
    );
    return reply.send({ success: true, data: { payments: rows } });
  });

  app.post('/yookassa/webhook', async (request, reply) => {
    const event = request.body as Record<string, unknown>;
    console.log('[YooKassa webhook]', JSON.stringify(event));
    return reply.send({ success: true });
  });
}
