import Fastify from 'fastify';
import fastifyJwt from '@fastify/jwt';
import fastifyCors from '@fastify/cors';
import fastifyRateLimit from '@fastify/rate-limit';
import fastifyMultipart from '@fastify/multipart';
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
import { consentRoutes } from './routes/consents';
import { userRoutes } from './routes/users';
import { closeDriver } from './db/client';

const app = Fastify({
  bodyLimit: Number(process.env.BODY_LIMIT) || 65536,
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
app.decorateRequest('actor', null);

// Security: DoS/flood protection. Key by verified user id (authenticated), else by IP.
// A raw token must NOT be trusted as the key: an attacker could rotate it per request
// to get a fresh bucket each time and bypass the limit entirely.
app.register(fastifyRateLimit, {
  global: true,
  max: Number(process.env.RATE_LIMIT_MAX) || 120,
  timeWindow: process.env.RATE_LIMIT_WINDOW || '1 minute',
  keyGenerator: (request) => {
    const token = request.headers['x-auth-token'];
    if (typeof token === 'string' && token) {
      try {
        const payload = app.jwt.verify<{ id: string }>(token);
        if (payload?.id) return `user:${payload.id}`;
      } catch {
        // invalid/forged token → fall through to IP-based limiting
      }
    }
    return request.ip;
  },
});

// Avatar uploads. Multipart bodies are streamed by busboy, not buffered through Fastify's
// own `bodyLimit` (that limit only applies to content-type parsers registered with
// `parseAs: 'string'|'buffer'`), so this fileSize limit is the sole enforcement point.
app.register(fastifyMultipart, {
  limits: { fileSize: 512 * 1024, files: 1, fields: 2 },
});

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
app.register(consentRoutes, { prefix: '/api/consents' });
app.register(userRoutes, { prefix: '/api/users' });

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
