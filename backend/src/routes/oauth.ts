import { FastifyInstance } from 'fastify';
import fastifyOauth2, { OAuth2Namespace } from '@fastify/oauth2';

declare module 'fastify' {
  interface FastifyInstance {
    googleOAuth2: OAuth2Namespace;
  }
}
import { TypedValues } from 'ydb-sdk';
import { v4 as uuidv4 } from 'uuid';
import { getDriver } from '../db/client';
import { queryRows, execQuery } from '../db/helpers';
import { optStr } from '../db/params';

const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '';
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || '';
const FRONTEND_URL = process.env.FRONTEND_URL || 'https://heroleaguetraining.website.yandexcloud.net';
const BACKEND_URL = process.env.BACKEND_URL || 'https://bbaoa8u0si8nb2b4ii0i.containers.yandexcloud.net';

export async function oauthRoutes(app: FastifyInstance): Promise<void> {
  if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET) {
    app.get('/google', async (_req, reply) => {
      reply.status(503).send({ success: false, error: 'Google OAuth not configured' });
    });
    app.get('/google/callback', async (_req, reply) => {
      reply.status(503).send({ success: false, error: 'Google OAuth not configured' });
    });
    return;
  }

  await app.register(fastifyOauth2, {
    name: 'googleOAuth2',
    scope: ['openid', 'email', 'profile'],
    credentials: {
      client: {
        id: GOOGLE_CLIENT_ID,
        secret: GOOGLE_CLIENT_SECRET,
      },
      auth: fastifyOauth2.GOOGLE_CONFIGURATION,
    },
    startRedirectPath: '/api/auth/google',
    callbackUri: `${BACKEND_URL}/api/auth/google/callback`,
    pkce: 'S256',
  });

  app.get('/google/callback', async (request, reply) => {
    try {
      const token = await app.googleOAuth2.getAccessTokenFromAuthorizationCodeFlow(request);
      const accessToken = token.token.access_token as string;

      const profileRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
        headers: { Authorization: `Bearer ${accessToken}` },
      });

      if (!profileRes.ok) {
        return reply.redirect(`${FRONTEND_URL}/#/login?error=google_profile_failed`);
      }

      const profile = await profileRes.json() as {
        id: string;
        email: string;
        name: string;
        picture?: string;
      };

      const driver = await getDriver();
      const existing = await queryRows(driver,
        'SELECT id, email, name, role FROM users WHERE email = $email LIMIT 1;',
        { $email: TypedValues.utf8(profile.email) }
      );

      let userId: string;
      let userRole: string;

      if (existing.length > 0) {
        userId = String(existing[0].id);
        userRole = String(existing[0].role);
      } else {
        userId = uuidv4();
        userRole = 'user';
        const now = Date.now();
        await execQuery(driver,
          `UPSERT INTO users (id, email, phone, password_hash, name, city, level, avatar_url, role, created_at, updated_at)
           VALUES ($id, $email, $phone, $password_hash, $name, $city, $level, $avatar_url, $role, $created_at, $updated_at);`,
          {
            $id: TypedValues.utf8(userId),
            $email: optStr(profile.email),
            $phone: optStr(null),
            $password_hash: TypedValues.utf8(''),
            $name: TypedValues.utf8(profile.name || profile.email),
            $city: optStr(null),
            $level: TypedValues.utf8('beginner'),
            $avatar_url: optStr(profile.picture || null),
            $role: TypedValues.utf8(userRole),
            $created_at: TypedValues.uint64(now),
            $updated_at: TypedValues.uint64(now),
          }
        );
      }

      const jwt = app.jwt.sign(
        { id: userId, email: profile.email, role: userRole },
        { expiresIn: '7d' }
      );

      return reply.redirect(`${FRONTEND_URL}/#/?token=${jwt}`);
    } catch (err) {
      app.log.error(err);
      return reply.redirect(`${FRONTEND_URL}/#/login?error=oauth_failed`);
    }
  });
}
