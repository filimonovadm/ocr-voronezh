import { FastifyInstance } from 'fastify';
import { v4 as uuidv4 } from 'uuid';
import { TypedValues } from 'ydb-sdk';
import { getDriver } from '../db/client';
import { requireAuth } from '../middleware/auth';
import { queryRows, execQuery } from '../db/helpers';

export async function subscriptionRoutes(app: FastifyInstance): Promise<void> {
  app.get('/my', { preHandler: requireAuth }, async (request, reply) => {
    const driver = await getDriver();
    const rows = await queryRows(driver,
      'SELECT * FROM subscriptions WHERE user_id = $uid ORDER BY created_at DESC LIMIT 100;',
      { $uid: TypedValues.utf8(request.user.id) }
    );
    return reply.send({ success: true, data: { subscriptions: rows } });
  });

  app.post('/purchase', { preHandler: requireAuth }, async (request, reply) => {
    const { type, name, level, balance, price } = request.body as { type: string; name: string; level: string; balance: number; price: number };
    const driver = await getDriver();
    const id = uuidv4();
    const now = Date.now();
    const ONE_MONTH = 30 * 24 * 60 * 60 * 1000;

    await execQuery(driver,
      `UPSERT INTO subscriptions (id, user_id, type, name, level, status, balance, starts_at, expires_at, created_at)
       VALUES ($id, $uid, $type, $name, $level, $status, $balance, $starts_at, $expires_at, $created_at);`,
      {
        $id: TypedValues.utf8(id),
        $uid: TypedValues.utf8(request.user.id),
        $type: TypedValues.utf8(type || 'monthly'),
        $name: TypedValues.utf8(name || 'Абонемент'),
        $level: TypedValues.utf8(level || 'standard'),
        $status: TypedValues.utf8('active'),
        $balance: TypedValues.uint32(balance || 8),
        $starts_at: TypedValues.uint64(now),
        $expires_at: TypedValues.uint64(now + ONE_MONTH),
        $created_at: TypedValues.uint64(now),
      }
    );

    const paymentId = uuidv4();
    await execQuery(driver,
      `UPSERT INTO payments (id, user_id, booking_id, amount, currency, method, status, created_at)
       VALUES ($pid, $uid, $bid, $amount, $currency, $method, $status, $created_at);`,
      {
        $pid: TypedValues.utf8(paymentId),
        $uid: TypedValues.utf8(request.user.id),
        $bid: TypedValues.utf8(id),
        $amount: TypedValues.uint64(price || 0),
        $currency: TypedValues.utf8('RUB'),
        $method: TypedValues.utf8('stub'),
        $status: TypedValues.utf8('completed'),
        $created_at: TypedValues.uint64(now),
      }
    );
    return reply.status(201).send({ success: true, data: { id, status: 'active' } });
  });

  app.post('/:id/freeze', { preHandler: requireAuth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const { until } = request.body as { until?: string };
    const driver = await getDriver();

    const rows = await queryRows(driver,
      'SELECT id, status FROM subscriptions WHERE id = $id AND user_id = $uid LIMIT 1;',
      { $id: TypedValues.utf8(id), $uid: TypedValues.utf8(request.user.id) }
    );
    if (!rows.length) return reply.status(404).send({ success: false, error: 'Subscription not found' });
    if (String(rows[0].status) !== 'active') {
      return reply.status(400).send({ success: false, error: 'Subscription is not active' });
    }

    const now = Date.now();
    const frozenUntil = until ? new Date(until).getTime() : now + 30 * 24 * 60 * 60 * 1000;
    await execQuery(driver,
      'UPDATE subscriptions SET status = "frozen", frozen_at = $now, frozen_until = $until WHERE id = $id;',
      { $now: TypedValues.uint64(now), $until: TypedValues.uint64(frozenUntil), $id: TypedValues.utf8(id) }
    );
    return reply.send({ success: true, data: { frozen: true } });
  });

  app.post('/:id/unfreeze', { preHandler: requireAuth }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const driver = await getDriver();
    await execQuery(driver,
      `UPDATE subscriptions SET status = "active", frozen_at = NULL, frozen_until = NULL WHERE id = $id AND user_id = $uid;`,
      { $id: TypedValues.utf8(id), $uid: TypedValues.utf8(request.user.id) }
    );
    return reply.send({ success: true, data: { unfrozen: true } });
  });
}
