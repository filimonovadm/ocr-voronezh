import Fastify from 'fastify';
import fastifyJwt from '@fastify/jwt';
import fastifyCors from '@fastify/cors';
import { authRoutes } from './routes/auth';
import { oauthRoutes } from './routes/oauth';
import { scheduleRoutes } from './routes/schedule';
import { bookingRoutes } from './routes/bookings';
import { trainerRoutes } from './routes/trainers';
import { subscriptionRoutes } from './routes/subscriptions';
import { newsRoutes } from './routes/news';
import { familyRoutes } from './routes/family';
import { adminRoutes } from './routes/admin';
import { cityRoutes } from './routes/cities';
import { venueRoutes } from './routes/venues';
import { paymentRoutes } from './routes/payments';
import { qrRoutes } from './routes/qr';
import { closeDriver } from './db/client';

const app = Fastify({
  logger: {
    level: process.env.LOG_LEVEL || 'info',
    ...(process.env.NODE_ENV !== 'production' && {
      transport: { target: 'pino-pretty', options: { colorize: true } },
    }),
  },
});

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  console.error('JWT_SECRET env variable is required');
  process.exit(1);
}

app.register(fastifyCors, {
  origin: process.env.CORS_ORIGIN || '*',
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Auth-Token'],
});

app.register(fastifyJwt, { secret: JWT_SECRET });

app.register(authRoutes, { prefix: '/api/auth' });
app.register(oauthRoutes, { prefix: '/api/auth' });
app.register(scheduleRoutes, { prefix: '/api/schedule' });
app.register(bookingRoutes, { prefix: '/api/bookings' });
app.register(trainerRoutes, { prefix: '/api/trainers' });
app.register(subscriptionRoutes, { prefix: '/api/subscriptions' });
app.register(newsRoutes, { prefix: '/api/news' });
app.register(familyRoutes, { prefix: '/api/family' });
app.register(adminRoutes, { prefix: '/api/admin' });
app.register(cityRoutes, { prefix: '/api/cities' });
app.register(venueRoutes, { prefix: '/api/venues' });
app.register(paymentRoutes, { prefix: '/api/payments' });
app.register(qrRoutes, { prefix: '/api/qr' });

app.get('/health', async () => ({ status: 'ok', timestamp: Date.now() }));

app.setErrorHandler((error, _request, reply) => {
  app.log.error(error);
  const statusCode = error.statusCode ?? 500;
  reply.status(statusCode).send({
    success: false,
    error: statusCode < 500 ? error.message : 'Internal Server Error',
  });
});

const start = async (): Promise<void> => {
  const port = Number(process.env.PORT) || 3000;
  const host = process.env.HOST || '0.0.0.0';

  try {
    await app.listen({ port, host });
    console.log(`Server running on ${host}:${port}`);
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
};

const shutdown = async (): Promise<void> => {
  await app.close();
  await closeDriver();
  process.exit(0);
};

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

start();
