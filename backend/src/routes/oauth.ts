import { FastifyInstance } from 'fastify';
import { TypedValues } from 'ydb-sdk';
import { v4 as uuidv4 } from 'uuid';
import { getDriver } from '../db/client';
import { queryRows, execQuery } from '../db/helpers';
import { optStr } from '../db/params';

const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '';
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || '';
const FRONTEND_URL = process.env.FRONTEND_URL || 'https://heroleaguetraining.website.yandexcloud.net';
const BACKEND_URL = process.env.BACKEND_URL || 'https://bbaoa8u0si8nb2b4ii0i.containers.yandexcloud.net';

const CALLBACK_URI = `${BACKEND_URL}/api/auth/google/callback`;

export async function oauthRoutes(app: FastifyInstance): Promise<void> {
  app.get('/google', async (_req, reply) => {
    if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET) {
      return reply.status(503).send({ success: false, error: 'Google OAuth not configured' });
    }
    const params = new URLSearchParams({
      client_id: GOOGLE_CLIENT_ID,
      redirect_uri: CALLBACK_URI,
      response_type: 'code',
      scope: 'openid email profile',
      access_type: 'online',
    });
    return reply.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
  });

  app.get('/google/callback', async (request, reply) => {
    if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET) {
      return reply.redirect(`${FRONTEND_URL}/#/login?error=oauth_not_configured`);
    }

    const { code, error } = request.query as { code?: string; error?: string };

    if (error || !code) {
      return reply.redirect(`${FRONTEND_URL}/#/login?error=oauth_denied`);
    }

    try {
      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code,
          client_id: GOOGLE_CLIENT_ID,
          client_secret: GOOGLE_CLIENT_SECRET,
          redirect_uri: CALLBACK_URI,
          grant_type: 'authorization_code',
        }).toString(),
      });

      if (!tokenRes.ok) {
        app.log.error('Google token exchange failed: ' + await tokenRes.text());
        return reply.redirect(`${FRONTEND_URL}/#/login?error=google_token_failed`);
      }

      const tokenData = await tokenRes.json() as { access_token: string };

      const profileRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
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

      return reply.redirect(`${FRONTEND_URL}/#/login?token=${jwt}`);
    } catch (err) {
      app.log.error(err);
      return reply.redirect(`${FRONTEND_URL}/#/login?error=oauth_failed`);
    }
  });
}
