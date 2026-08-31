export type TelegramPost = {
  tg_id: string;
  text: string;
  image_url: string | null;
  published_at: number;
};

// Minimal structural subset of the Fastify/pino logger, so this module can be
// used both from a route (request.log) and from a CLI tool (console adapter).
export type PhaseLogger = {
  info: (obj: Record<string, unknown>) => void;
};

export type FetchTelegramOptions = {
  logger?: PhaseLogger;
  perAttemptTimeoutMs?: number;
  totalBudgetMs?: number;
};

const USER_AGENT = 'Mozilla/5.0 (compatible; HeroLeague/1.0)';
const FETCH_TIMEOUT_MS = 8_000;
const TOTAL_BUDGET_MS = 20_000;
const MAX_ATTEMPTS = 3;

export class TelegramFetchError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'TelegramFetchError';
    this.status = status;
  }
}

function errMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// t.me is unreachable from some datacenters (Yandex Cloud among them) and the
// connection hangs without ever rejecting. Both the per-attempt timeout and the
// total budget are load-bearing: without them the retry loop is dead code and
// the caller is killed by its platform execution timeout instead.
export async function fetchTelegramHtml(
  channel: string,
  opts: FetchTelegramOptions = {}
): Promise<string> {
  const timeoutMs = opts.perAttemptTimeoutMs ?? FETCH_TIMEOUT_MS;
  const budgetMs = opts.totalBudgetMs ?? TOTAL_BUDGET_MS;
  const deadline = Date.now() + budgetMs;
  const url = `https://t.me/s/${channel}`;
  let lastErr: unknown;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const remainingMs = deadline - Date.now();
    if (remainingMs <= 0) {
      throw new TelegramFetchError(
        `Telegram fetch exceeded its ${budgetMs}ms budget after ${attempt - 1} attempt(s): ${errMessage(lastErr)}`,
        504
      );
    }

    const startedAt = Date.now();
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': USER_AGENT },
        redirect: 'follow',
        signal: AbortSignal.timeout(Math.min(timeoutMs, remainingMs)),
      });
      // Without this a 403/429 body falls through to the marker check below and
      // gets reported as "public preview is disabled", which is misleading.
      if (!res.ok) {
        throw new Error(`Telegram responded with HTTP ${res.status}`);
      }
      const html = await res.text();
      opts.logger?.info({
        phase: 'fetch',
        ms: Date.now() - startedAt,
        attempt,
        status: res.status,
        bytes: html.length,
      });

      if (!html.includes('tgme_widget_message_wrap')) {
        throw new TelegramFetchError(
          `Telegram web preview is disabled for channel "${channel}". Enable "Public Preview" in the channel settings.`,
          422
        );
      }

      return html;
    } catch (e) {
      if (e instanceof TelegramFetchError) throw e;
      lastErr = e;
      opts.logger?.info({
        phase: 'fetch',
        ms: Date.now() - startedAt,
        attempt,
        error: errMessage(e),
      });
      if (attempt < MAX_ATTEMPTS) {
        await sleep(Math.max(0, Math.min(500 * attempt, deadline - Date.now())));
      }
    }
  }

  throw new TelegramFetchError(
    `Failed to fetch Telegram after ${MAX_ATTEMPTS} attempts: ${errMessage(lastErr)}`,
    502
  );
}

export function parseTelegramPosts(html: string): TelegramPost[] {
  const posts: TelegramPost[] = [];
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
