import { FastifyInstance } from 'fastify';
import { createHmac } from 'crypto';
import { TypedValues } from 'ydb-sdk';
import { getDriver } from '../db/client';
import { requireAuth } from '../middleware/auth';
import { queryRows } from '../db/helpers';

export async function qrRoutes(app: FastifyInstance): Promise<void> {
  app.get('/', { preHandler: requireAuth }, async (request, reply) => {
    const driver = await getDriver();
    const subRows = await queryRows(driver,
      'SELECT id, name, level FROM subscriptions WHERE user_id = $uid AND status = "active" ORDER BY expires_at DESC LIMIT 1;',
      { $uid: TypedValues.utf8(request.user.id) }
    );

    const subscription = subRows[0] ?? null;
    const timestamp = Date.now();
    const payload = JSON.stringify({ uid: request.user.id, sid: subscription?.id ?? null, t: timestamp });
    const secret = process.env.JWT_SECRET || 'secret';
    const signature = createHmac('sha256', secret).update(payload).digest('hex').substring(0, 16);

    return reply.send({
      success: true,
      data: {
        qr_data: `hltraining:${Buffer.from(payload).toString('base64')}.${signature}`,
        subscription_name: subscription?.name ?? null,
        subscription_level: subscription?.level ?? null,
        generated_at: timestamp,
      },
    });
  });
}
