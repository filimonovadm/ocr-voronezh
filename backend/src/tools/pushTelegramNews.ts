import { fetchTelegramHtml, parseTelegramPosts, PhaseLogger } from '../lib/telegram';

const PUSH_TIMEOUT_MS = 20_000;

const logger: PhaseLogger = {
  info: (obj) => console.log(JSON.stringify(obj)),
};

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    console.error(`Missing required env var: ${name}`);
    process.exit(1);
  }
  return value;
}

async function main(): Promise<void> {
  const channel = requireEnv('TG_CHANNEL');
  const ingestUrl = requireEnv('INGEST_URL');
  const ingestSecret = requireEnv('INGEST_SECRET');

  const html = await fetchTelegramHtml(channel, { logger });
  const posts = parseTelegramPosts(html);
  logger.info({ phase: 'parse', parsed: posts.length });

  if (!posts.length) {
    console.error('Parsed zero posts — the channel markup likely changed');
    process.exit(1);
  }

  const res = await fetch(ingestUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Ingest-Secret': ingestSecret,
    },
    body: JSON.stringify({ posts }),
    signal: AbortSignal.timeout(PUSH_TIMEOUT_MS),
  });

  const responseText = await res.text();
  if (!res.ok) {
    console.error(`Ingest failed with HTTP ${res.status}: ${responseText}`);
    process.exit(1);
  }

  logger.info({ phase: 'ingest', status: res.status, response: responseText });
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : String(e));
  process.exit(1);
});
