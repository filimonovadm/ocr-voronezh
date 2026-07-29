import { FastifyInstance } from 'fastify';
import { TypedValues } from 'ydb-sdk';
import { v4 as uuidv4 } from 'uuid';
import { getDriver } from '../db/client';
import { queryRows, execQuery } from '../db/helpers';
import { optStr } from '../db/params';
import { normalizeEmail } from '../utils/email';

const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '';
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || '';
const YANDEX_CLIENT_ID = process.env.YANDEX_CLIENT_ID || '';
const YANDEX_CLIENT_SECRET = process.env.YANDEX_CLIENT_SECRET || '';
const FRONTEND_URL = process.env.FRONTEND_URL || 'https://ocr-voronezh.filimonovdenis.ru';
const BACKEND_URL = process.env.BACKEND_URL || 'https://bbaoa8u0si8nb2b4ii0i.containers.yandexcloud.net';

const GOOGLE_CALLBACK_URI = `${BACKEND_URL}/api/auth/google/callback`;
const YANDEX_CALLBACK_URI = `${BACKEND_URL}/api/auth/yandex/callback`;

interface OAuthProfile {
  provider: 'google' | 'yandex';
  providerId: string;
  email: string | null;
  name: string;
  avatar?: string | null;
}

async function findOrCreateOAuthUser(
  profile: OAuthProfile,
): Promise<{ userId: string; userRole: string; email: string }> {
  const driver = await getDriver();
  const email = normalizeEmail(profile.email);

  const byOAuth = await queryRows(driver,
    'SELECT id, email, role FROM users WHERE oauth_provider = $provider AND oauth_id = $oauth_id LIMIT 1;',
    { $provider: TypedValues.utf8(profile.provider), $oauth_id: TypedValues.utf8(profile.providerId) }
  );
  if (byOAuth.length > 0) {
    const existingEmail = byOAuth[0].email != null ? String(byOAuth[0].email) : '';
    return { userId: String(byOAuth[0].id), userRole: String(byOAuth[0].role), email: existingEmail };
  }

  if (email) {
    const byEmail = await queryRows(driver,
      'SELECT id, email, role, oauth_provider, oauth_id, avatar_url FROM users WHERE email = $email LIMIT 1;',
      { $email: TypedValues.utf8(email) }
    );
    if (byEmail.length > 0) {
      const existing = byEmail[0];
      const linkedProvider = existing.oauth_provider != null ? String(existing.oauth_provider) : '';
      const linkedOAuthId = existing.oauth_id != null ? String(existing.oauth_id) : '';
      const currentAvatar = existing.avatar_url != null ? String(existing.avatar_url) : '';
      const needsOAuthLink = linkedProvider.length === 0 || linkedOAuthId.length === 0;
      const needsAvatar = currentAvatar.length === 0 && !!profile.avatar;

      if (needsOAuthLink || needsAvatar) {
        await execQuery(driver,
          `UPDATE users SET
             oauth_provider = COALESCE($oauth_provider, oauth_provider),
             oauth_id = COALESCE($oauth_id, oauth_id),
             avatar_url = COALESCE($avatar_url, avatar_url),
             updated_at = $updated_at
           WHERE id = $id;`,
          {
            $oauth_provider: optStr(needsOAuthLink ? profile.provider : undefined),
            $oauth_id: optStr(needsOAuthLink ? profile.providerId : undefined),
            $avatar_url: optStr(needsAvatar ? profile.avatar : undefined),
            $updated_at: TypedValues.uint64(Date.now()),
            $id: TypedValues.utf8(String(existing.id)),
          }
        );
      }

      return { userId: String(existing.id), userRole: String(existing.role), email };
    }
  }

  const userId = uuidv4();
  const userRole = 'athlete';
  const now = Date.now();
  await execQuery(driver,
    `UPSERT INTO users (id, email, phone, password_hash, name, city, level, avatar_url, role, oauth_provider, oauth_id, created_at, updated_at)
     VALUES ($id, $email, $phone, $password_hash, $name, $city, $level, $avatar_url, $role, $oauth_provider, $oauth_id, $created_at, $updated_at);`,
    {
      $id: TypedValues.utf8(userId),
      $email: optStr(email),
      $phone: optStr(null),
      $password_hash: TypedValues.utf8(''),
      $name: TypedValues.utf8(profile.name || email || profile.provider),
      $city: optStr(null),
      $level: TypedValues.utf8('beginner'),
      $avatar_url: optStr(profile.avatar || null),
      $role: TypedValues.utf8(userRole),
      $oauth_provider: optStr(profile.provider),
      $oauth_id: optStr(profile.providerId),
      $created_at: TypedValues.uint64(now),
      $updated_at: TypedValues.uint64(now),
    }
  );
  return { userId, userRole, email: email || '' };
}

export async function oauthRoutes(app: FastifyInstance): Promise<void> {
  app.get('/google', async (_req, reply) => {
    if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET) {
      return reply.status(503).send({ success: false, error: 'Google OAuth not configured' });
    }
    const params = new URLSearchParams({
      client_id: GOOGLE_CLIENT_ID,
      redirect_uri: GOOGLE_CALLBACK_URI,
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
          redirect_uri: GOOGLE_CALLBACK_URI,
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

      const { userId, userRole, email } = await findOrCreateOAuthUser({
        provider: 'google',
        providerId: String(profile.id),
        email: profile.email,
        name: profile.name || profile.email,
        avatar: profile.picture || null,
      });

      const jwt = app.jwt.sign(
        { id: userId, email, role: userRole },
        { expiresIn: '7d' }
      );

      return reply.redirect(`${FRONTEND_URL}/#/login?token=${jwt}`);
    } catch (err) {
      app.log.error(err);
      return reply.redirect(`${FRONTEND_URL}/#/login?error=oauth_failed`);
    }
  });

  app.get('/yandex', async (_req, reply) => {
    if (!YANDEX_CLIENT_ID || !YANDEX_CLIENT_SECRET) {
      return reply.status(503).send({ success: false, error: 'Yandex OAuth not configured' });
    }
    const params = new URLSearchParams({
      response_type: 'code',
      client_id: YANDEX_CLIENT_ID,
      redirect_uri: YANDEX_CALLBACK_URI,
      scope: 'login:info login:email',
    });
    return reply.redirect(`https://oauth.yandex.ru/authorize?${params.toString()}`);
  });

  app.get('/yandex/callback', async (request, reply) => {
    if (!YANDEX_CLIENT_ID || !YANDEX_CLIENT_SECRET) {
      return reply.redirect(`${FRONTEND_URL}/#/login?error=oauth_not_configured`);
    }

    const { code, error } = request.query as { code?: string; error?: string };

    if (error || !code) {
      return reply.redirect(`${FRONTEND_URL}/#/login?error=oauth_denied`);
    }

    try {
      const tokenRes = await fetch('https://oauth.yandex.ru/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          code,
          client_id: YANDEX_CLIENT_ID,
          client_secret: YANDEX_CLIENT_SECRET,
        }).toString(),
      });

      if (!tokenRes.ok) {
        app.log.error('Yandex token exchange failed: ' + await tokenRes.text());
        return reply.redirect(`${FRONTEND_URL}/#/login?error=yandex_token_failed`);
      }

      const tokenData = await tokenRes.json() as { access_token: string };

      // NOTE: Yandex requires the "OAuth" token-type prefix, NOT "Bearer".
      const profileRes = await fetch('https://login.yandex.ru/info?format=json', {
        headers: { Authorization: `OAuth ${tokenData.access_token}` },
      });

      if (!profileRes.ok) {
        return reply.redirect(`${FRONTEND_URL}/#/login?error=yandex_profile_failed`);
      }

      const profile = await profileRes.json() as {
        id: string;
        login?: string;
        default_email?: string;
        emails?: string[];
        real_name?: string;
        display_name?: string;
        first_name?: string;
        last_name?: string;
        is_avatar_empty?: boolean;
        default_avatar_id?: string;
      };

      const email = profile.default_email
        || (profile.emails && profile.emails.length > 0 ? profile.emails[0] : null)
        || null;

      const name = profile.real_name
        || profile.display_name
        || [profile.first_name, profile.last_name].filter(Boolean).join(' ')
        || profile.login
        || email
        || 'Яндекс пользователь';

      const avatar = profile.default_avatar_id && !profile.is_avatar_empty
        ? `https://avatars.yandex.net/get-yapic/${profile.default_avatar_id}/islands-200`
        : null;

      const { userId, userRole, email: userEmail } = await findOrCreateOAuthUser({
        provider: 'yandex',
        providerId: String(profile.id),
        email,
        name,
        avatar,
      });

      const jwt = app.jwt.sign(
        { id: userId, email: userEmail, role: userRole },
        { expiresIn: '7d' }
      );

      return reply.redirect(`${FRONTEND_URL}/#/login?token=${jwt}`);
    } catch (err) {
      app.log.error(err);
      return reply.redirect(`${FRONTEND_URL}/#/login?error=oauth_failed`);
    }
  });
}
