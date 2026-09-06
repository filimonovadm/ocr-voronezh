import { FastifyInstance } from 'fastify';
import { v4 as uuidv4 } from 'uuid';
import { TypedValues, Ydb } from 'ydb-sdk';
import { getDriver } from '../db/client';
import { requireAdmin, requireTrainerOrAdmin, JwtPayload } from '../middleware/auth';
import { queryRows, execQuery } from '../db/helpers';
import { optStr } from '../db/params';
import {
  fetchTelegramHtml,
  parseTelegramPosts,
  PhaseLogger,
  TelegramFetchError,
  TelegramPost,
} from '../lib/telegram';

const TG_CHANNEL = process.env.TG_CHANNEL || '';
const INGEST_SECRET = process.env.INGEST_SECRET || '';

const MAX_INGEST_POSTS = 50;
const MAX_TG_ID_LENGTH = 32;
const MAX_TEXT_LENGTH = 8000;
const MAX_IMAGE_URL_LENGTH = 1000;

type SyncResult =
  | { ok: true; synced: number; total: number }
  | { ok: false; status: number; error: string };

async function upsertPosts(posts: TelegramPost[], log?: PhaseLogger): Promise<{ synced: number; total: number }> {
  if (!posts.length) return { synced: 0, total: 0 };

  const driver = await getDriver();
  const readStartedAt = Date.now();
  const existing = await queryRows(driver, 'SELECT source_id FROM news WHERE source_id IS NOT NULL LIMIT 10000;');
  const existingIds = new Set(existing.map((r) => String(r.source_id)));
  log?.info({ phase: 'db_read', ms: Date.now() - readStartedAt, known: existingIds.size });

  const writeStartedAt = Date.now();
  const newPosts = posts.filter((post) => !existingIds.has(`tg:${post.tg_id}`));
  if (newPosts.length > 0) {
    const valuesClauses: string[] = [];
    const params: Record<string, Ydb.ITypedValue> = {};
    const batchNow = Date.now();
    for (let i = 0; i < newPosts.length; i++) {
      const post = newPosts[i];
      const firstLine = post.text.split('\n')[0].slice(0, 100);
      valuesClauses.push(
        `($id_${i}, $title_${i}, $body_${i}, $image_url_${i}, $type_${i}, $city_${i}, $pub_${i}, $now_${i}, $source_id_${i})`
      );
      params[`$id_${i}`] = TypedValues.utf8(uuidv4());
      params[`$title_${i}`] = TypedValues.utf8(firstLine);
      params[`$body_${i}`] = TypedValues.utf8(post.text);
      params[`$image_url_${i}`] = optStr(post.image_url);
      params[`$type_${i}`] = TypedValues.utf8('news');
      params[`$city_${i}`] = optStr('');
      params[`$pub_${i}`] = TypedValues.uint64(post.published_at);
      params[`$now_${i}`] = TypedValues.uint64(batchNow);
      params[`$source_id_${i}`] = TypedValues.utf8(`tg:${post.tg_id}`);
    }
    await execQuery(driver,
      `UPSERT INTO news (id, title, body, image_url, type, city, published_at, created_at, source_id)
       VALUES ${valuesClauses.join(',\n       ')};`,
      params
    );
  }
  const synced = newPosts.length;
  log?.info({ phase: 'db_write', ms: Date.now() - writeStartedAt, synced, skipped: posts.length - synced });

  return { synced, total: posts.length };
}

async function runTelegramSync(log?: PhaseLogger): Promise<SyncResult> {
  if (!TG_CHANNEL) {
    return { ok: false, status: 503, error: 'Telegram sync is not configured: TG_CHANNEL is not set' };
  }

  let html: string;
  try {
    html = await fetchTelegramHtml(TG_CHANNEL, { logger: log });
  } catch (e) {
    const status = e instanceof TelegramFetchError ? e.status : 502;
    return { ok: false, status, error: e instanceof Error ? e.message : String(e) };
  }

  const parseStartedAt = Date.now();
  const posts = parseTelegramPosts(html);
  log?.info({ phase: 'parse', ms: Date.now() - parseStartedAt, parsed: posts.length });

  const { synced, total } = await upsertPosts(posts, log);
  return { ok: true, synced, total };
}

type IngestBody = {
  posts?: unknown;
  messages?: Array<{ details?: { payload?: string } }>;
};

// Hand-rolled instead of a route JSON Schema because this endpoint must keep
// accepting the unrelated Yandex Cloud timer body shape ({messages:[...]}).
function validateIngestPosts(raw: unknown): { ok: true; posts: TelegramPost[] } | { ok: false; error: string } {
  if (!Array.isArray(raw)) {
    return { ok: false, error: 'posts must be an array' };
  }
  if (raw.length > MAX_INGEST_POSTS) {
    return { ok: false, error: `posts must contain at most ${MAX_INGEST_POSTS} items` };
  }

  const posts: TelegramPost[] = [];
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    if (typeof item !== 'object' || item === null) {
      return { ok: false, error: `posts[${i}] must be an object` };
    }
    const { tg_id, text, image_url, published_at } = item as Record<string, unknown>;

    if (typeof tg_id !== 'string' || !tg_id || tg_id.length > MAX_TG_ID_LENGTH) {
      return { ok: false, error: `posts[${i}].tg_id must be a non-empty string of at most ${MAX_TG_ID_LENGTH} chars` };
    }
    if (typeof text !== 'string' || !text || text.length > MAX_TEXT_LENGTH) {
      return { ok: false, error: `posts[${i}].text must be a non-empty string of at most ${MAX_TEXT_LENGTH} chars` };
    }
    if (image_url !== null && image_url !== undefined
      && (typeof image_url !== 'string' || image_url.length > MAX_IMAGE_URL_LENGTH)) {
      return { ok: false, error: `posts[${i}].image_url must be null or a string of at most ${MAX_IMAGE_URL_LENGTH} chars` };
    }
    if (typeof published_at !== 'number' || !Number.isInteger(published_at) || published_at < 0) {
      return { ok: false, error: `posts[${i}].published_at must be a non-negative integer timestamp` };
    }

    posts.push({
      tg_id,
      text,
      image_url: typeof image_url === 'string' ? image_url : null,
      published_at,
    });
  }

  return { ok: true, posts };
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

  app.post('/sync/telegram', { preHandler: requireAdmin }, async (request, reply) => {
    const result = await runTelegramSync(request.log);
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
    const body = request.body as IngestBody | undefined;
    const payload = body?.messages?.[0]?.details?.payload;
    const provided = typeof header === 'string' ? header : typeof payload === 'string' ? payload : undefined;
    if (provided !== INGEST_SECRET) {
      return reply.status(401).send({ success: false, error: 'Unauthorized' });
    }

    // Push mode: the caller already fetched and parsed the channel, so nothing
    // outbound happens here. t.me is unreachable from this container.
    if (body?.posts !== undefined) {
      const validated = validateIngestPosts(body.posts);
      if (!validated.ok) {
        return reply.status(400).send({ success: false, error: validated.error });
      }
      const { synced, total } = await upsertPosts(validated.posts, request.log);
      return reply.send({ success: true, data: { synced, total } });
    }

    const result = await runTelegramSync(request.log);
    if (!result.ok) {
      return reply.status(result.status).send({ success: false, error: result.error });
    }
    return reply.send({ success: true, data: { synced: result.synced, total: result.total } });
  });
}
