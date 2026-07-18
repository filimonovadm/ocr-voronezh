import { FastifyInstance } from 'fastify';
import { v4 as uuidv4 } from 'uuid';
import { TypedValues, Ydb } from 'ydb-sdk';
import { getDriver } from '../db/client';
import { requireAdmin, requireTrainerOrAdmin, JwtPayload } from '../middleware/auth';
import { queryRows, execQuery } from '../db/helpers';
import { optStr } from '../db/params';

const TG_CHANNEL = process.env.TG_CHANNEL || 'heroleaguetraining_vrn';
const INGEST_SECRET = process.env.INGEST_SECRET || '';

type SyncResult =
  | { ok: true; synced: number; total: number }
  | { ok: false; status: number; error: string };

async function runTelegramSync(): Promise<SyncResult> {
  const url = `https://t.me/s/${TG_CHANNEL}`;
  let html = '';
  let lastErr: unknown;

  // Retry: t.me intermittently drops the first fetch on a cold container.
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; HeroLeague/1.0)' },
        redirect: 'follow',
      });
      html = await res.text();
      lastErr = undefined;
      break;
    } catch (e) {
      lastErr = e;
      await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
    }
  }

  if (lastErr) {
    return { ok: false, status: 502, error: `Failed to fetch Telegram: ${(lastErr as Error).message}` };
  }

  if (!html.includes('tgme_widget_message_wrap')) {
    return {
      ok: false,
      status: 422,
      error: 'Telegram web preview is disabled for this channel. Enable "Public Preview" in channel settings, or provide TG_API_ID/TG_API_HASH/TG_SESSION env vars for MTProto access.',
    };
  }

  const posts = parseTelegramPosts(html);
  if (!posts.length) {
    return { ok: true, synced: 0, total: 0 };
  }

  const driver = await getDriver();
  const existing = await queryRows(driver, 'SELECT source_id FROM news WHERE source_id IS NOT NULL;');
  const existingIds = new Set(existing.map((r) => String(r.source_id)));

  let synced = 0;
  for (const post of posts) {
    const sourceId = `tg:${post.tg_id}`;
    if (existingIds.has(sourceId)) continue;

    const firstLine = post.text.split('\n')[0].slice(0, 100);
    const id = uuidv4();
    await execQuery(driver,
      `UPSERT INTO news (id, title, body, image_url, type, city, published_at, created_at, source_id)
       VALUES ($id, $title, $body, $image_url, $type, $city, $pub, $now, $source_id);`,
      {
        $id: TypedValues.utf8(id),
        $title: TypedValues.utf8(firstLine),
        $body: TypedValues.utf8(post.text),
        $image_url: optStr(post.image_url ?? undefined),
        $type: TypedValues.utf8('news'),
        $city: optStr(''),
        $pub: TypedValues.uint64(post.published_at),
        $now: TypedValues.uint64(Date.now()),
        $source_id: TypedValues.utf8(sourceId),
      }
    );
    synced++;
  }

  return { ok: true, synced, total: posts.length };
}

function parseTelegramPosts(html: string): Array<{
  tg_id: string;
  text: string;
  image_url: string | null;
  published_at: number;
}> {
  const posts: Array<{ tg_id: string; text: string; image_url: string | null; published_at: number }> = [];
  const parts = html.split('tgme_widget_message_wrap');

  for (let i = 1; i < parts.length; i++) {
    const chunk = parts[i];

    const idM = chunk.match(/data-post="[^/]+\/(\d+)"/);
    if (!idM) continue;
    const tg_id = idM[1];

    const textM = chunk.match(/class="tgme_widget_message_text[^"]*"[^>]*>([\s\S]*?)<\/div>/);
    let text = '';
    if (textM) {
      text = textM[1]
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<[^>]+>/g, '')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .trim();
    }

    if (!text) continue;

    const dateM = chunk.match(/<time[^>]+datetime="([^"]+)"/);
    const published_at = dateM ? new Date(dateM[1]).getTime() : Date.now();

    const photoM = chunk.match(/tgme_widget_message_photo_wrap[^>]+style="[^"]*background-image:url\('([^']+)'\)/);
    const image_url = photoM ? photoM[1] : null;

    posts.push({ tg_id, text, image_url, published_at });
  }

  return posts;
}

export async function newsRoutes(app: FastifyInstance): Promise<void> {
  app.get('/', async (request, reply) => {
    const { city, type, page = 1, limit = 20 } = request.query as { city?: string; type?: string; page?: number; limit?: number };
    const driver = await getDriver();
    const rows = await queryRows(driver, 'SELECT id, title, body, image_url, type, city, published_at FROM news ORDER BY published_at DESC LIMIT 100;');
    let filtered = rows;
    if (city) filtered = filtered.filter((r) => !r.city || String(r.city) === city);
    if (type) filtered = filtered.filter((r) => String(r.type) === type);
    const offset = (Number(page) - 1) * Number(limit);
    return reply.send({ success: true, data: { news: filtered.slice(offset, offset + Number(limit)), total: filtered.length } });
  });

  app.get('/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const driver = await getDriver();
    const rows = await queryRows(driver, 'SELECT * FROM news WHERE id = $id LIMIT 1;', { $id: TypedValues.utf8(id) });
    if (!rows.length) return reply.status(404).send({ success: false, error: 'News not found' });
    return reply.send({ success: true, data: rows[0] });
  });

  app.post('/', { preHandler: requireTrainerOrAdmin }, async (request, reply) => {
    const user = request.user as JwtPayload;
    const { title, body, image_url, type, city } = request.body as { title: string; body: string; image_url?: string; type: string; city?: string };
    if (!title || !body || !type) return reply.status(400).send({ success: false, error: 'title, body, type required' });

    const driver = await getDriver();
    const id = uuidv4();
    const now = Date.now();
    await execQuery(driver,
      `UPSERT INTO news (id, title, body, image_url, type, city, published_at, created_at, author_id)
       VALUES ($id, $title, $body, $image_url, $type, $city, $pub, $now, $author_id);`,
      {
        $id: TypedValues.utf8(id),
        $title: TypedValues.utf8(title),
        $body: TypedValues.utf8(body),
        $image_url: optStr(image_url),
        $type: TypedValues.utf8(type),
        $city: optStr(city),
        $pub: TypedValues.uint64(now),
        $now: TypedValues.uint64(now),
        $author_id: TypedValues.utf8(user.id),
      }
    );
    return reply.status(201).send({ success: true, data: { id } });
  });

  app.patch('/:id', { preHandler: requireTrainerOrAdmin }, async (request, reply) => {
    const user = request.user as JwtPayload;
    const { id } = request.params as { id: string };
    const driver = await getDriver();

    const rows = await queryRows(driver, 'SELECT id, author_id FROM news WHERE id = $id LIMIT 1;', { $id: TypedValues.utf8(id) });
    if (!rows.length) return reply.status(404).send({ success: false, error: 'News not found' });

    const news = rows[0];
    if (user.role !== 'admin' && String(news.author_id) !== user.id) {
      return reply.status(403).send({ success: false, error: 'Forbidden' });
    }

    const { title, body, image_url, type, city } = request.body as { title?: string; body?: string; image_url?: string; type?: string; city?: string };

    const updates: string[] = [];
    const params: Record<string, Ydb.ITypedValue> = { $id: TypedValues.utf8(id) };

    if (title !== undefined) { updates.push('title = $title'); params.$title = TypedValues.utf8(title); }
    if (body !== undefined) { updates.push('body = $body'); params.$body = TypedValues.utf8(body); }
    if (image_url !== undefined) { updates.push('image_url = $image_url'); params.$image_url = optStr(image_url); }
    if (type !== undefined) { updates.push('type = $type'); params.$type = TypedValues.utf8(type); }
    if (city !== undefined) { updates.push('city = $city'); params.$city = optStr(city); }

    if (!updates.length) return reply.status(400).send({ success: false, error: 'No fields to update' });

    await execQuery(driver,
      `UPDATE news SET ${updates.join(', ')} WHERE id = $id;`,
      params
    );

    return reply.send({ success: true });
  });

  app.delete('/:id', { preHandler: requireTrainerOrAdmin }, async (request, reply) => {
    const user = request.user as JwtPayload;
    const { id } = request.params as { id: string };
    const driver = await getDriver();

    const rows = await queryRows(driver, 'SELECT id, author_id FROM news WHERE id = $id LIMIT 1;', { $id: TypedValues.utf8(id) });
    if (!rows.length) return reply.status(404).send({ success: false, error: 'News not found' });

    const news = rows[0];
    if (user.role !== 'admin' && String(news.author_id) !== user.id) {
      return reply.status(403).send({ success: false, error: 'Forbidden' });
    }

    await execQuery(driver, 'DELETE FROM news WHERE id = $id;', { $id: TypedValues.utf8(id) });
    return reply.send({ success: true });
  });

  app.post('/sync/telegram', { preHandler: requireAdmin }, async (_request, reply) => {
    const result = await runTelegramSync();
    if (!result.ok) {
      return reply.status(result.status).send({ success: false, error: result.error });
    }
    return reply.send({ success: true, data: { synced: result.synced, total: result.total } });
  });

  // No JWT: a YC Timer trigger calls this but cannot send custom headers, so the shared
  // secret is accepted from X-Ingest-Secret or the timer body (messages[0].details.payload).
  app.post('/sync/internal', async (request, reply) => {
    if (!INGEST_SECRET) {
      return reply.status(503).send({ success: false, error: 'Internal sync is not configured' });
    }
    const header = request.headers['x-ingest-secret'];
    const body = request.body as { messages?: Array<{ details?: { payload?: string } }> } | undefined;
    const payload = body?.messages?.[0]?.details?.payload;
    const provided = typeof header === 'string' ? header : typeof payload === 'string' ? payload : undefined;
    if (provided !== INGEST_SECRET) {
      return reply.status(401).send({ success: false, error: 'Unauthorized' });
    }

    const result = await runTelegramSync();
    if (!result.ok) {
      return reply.status(result.status).send({ success: false, error: result.error });
    }
    return reply.send({ success: true, data: { synced: result.synced, total: result.total } });
  });
}
