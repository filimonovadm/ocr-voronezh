/**
 * Продление расписания: копирует активные занятия недели-шаблона на каждую
 * неделю в диапазоне [--from, --to] (обе даты включительно, время МСК).
 *
 * - Пропускает слоты, где уже есть активное занятие того же тренера в то же время.
 * - Сохраняет recurrence_id/recurrence_rule шаблона (серия в админке остаётся одной).
 * - Копирует всё (описание, площадку, цену, вместимость); spots_taken = 0.
 *
 * Пример (PROD, сначала всегда --dry-run):
 *   cd backend
 *   YDB_ACCESS_TOKEN_CREDENTIALS=$(yc iam create-token --profile eminov) \
 *   YDB_ENDPOINT=grpcs://ydb.serverless.yandexcloud.net:2135 \
 *   YDB_DATABASE=/ru-central1/b1gmj6o3ob3p00n5d04v/etnosu397613r36883k0 \
 *   npm run extend-schedule -- --template-week 2026-12-21 --from 2027-01-01 --to 2027-05-31 --dry-run
 *
 * --template-week — понедельник недели, которую копируем.
 * История: 07.12.2026 расписание продлено этой командой (шаблон 2026-12-21) до 2027-05-31.
 */
import { randomUUID } from 'crypto';
import { TypedValues, Types, Ydb } from 'ydb-sdk';
import { getDriver, closeDriver } from '../db/client';
import { queryRows, execQuery } from '../db/helpers';

const MSK_OFFSET = 3 * 3600_000; // МСК без перехода на летнее время
const DAY = 86400_000;
const WEEK = 7 * DAY;
const BATCH = 50;

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

/** YYYY-MM-DD → unix ms начала этого дня по МСК */
function mskDayStart(value: string | undefined, name: string): number {
  const m = value?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) {
    console.error(`--${name} обязателен в формате YYYY-MM-DD`);
    process.exit(1);
  }
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) - MSK_OFFSET;
}

const fmt = (ms: number) => new Date(ms + MSK_OFFSET).toISOString().slice(0, 16).replace('T', ' ');

async function main(): Promise<void> {
  const dryRun = process.argv.includes('--dry-run');
  const tplFrom = mskDayStart(arg('template-week'), 'template-week');
  const from = mskDayStart(arg('from'), 'from');
  const to = mskDayStart(arg('to'), 'to') + DAY; // exclusive
  if (new Date(tplFrom + MSK_OFFSET).getUTCDay() !== 1) {
    console.error('--template-week должен быть понедельником');
    process.exit(1);
  }
  if (from < tplFrom + WEEK || to <= from) {
    console.error('Диапазон --from/--to должен идти после недели-шаблона и быть непустым');
    process.exit(1);
  }

  const driver = await getDriver();
  const range = (a: number, b: number) => ({ $a: TypedValues.uint64(a), $b: TypedValues.uint64(b) });

  const tpl = await queryRows(driver,
    'SELECT * FROM sessions WHERE start_time >= $a AND start_time < $b AND status = "active";',
    range(tplFrom, tplFrom + WEEK));
  console.log(`Шаблон ${fmt(tplFrom).slice(0, 10)}: ${tpl.length} активных занятий`);
  if (!tpl.length) throw new Error('В неделе-шаблоне нет активных занятий');

  const existing = await queryRows(driver,
    'SELECT trainer_id, start_time FROM sessions WHERE start_time >= $a AND start_time < $b AND status = "active";',
    range(from, to));
  const taken = new Set(existing.map((e) => `${e.trainer_id}|${Number(e.start_time)}`));

  type Clone = { src: Record<string, unknown>; id: string; start: number; rid: string; rule: string };
  const rows: Clone[] = [];
  let skipped = 0;
  for (const s of tpl) {
    const st = Number(s.start_time);
    const jsDay = new Date(st + MSK_OFFSET).getUTCDay();
    const rule = (s.recurrence_rule as string | null)
      || JSON.stringify({ type: 'weekly', days: [jsDay === 0 ? 6 : jsDay - 1] });
    const rid = (s.recurrence_id as string | null) || randomUUID();
    for (let t = st + Math.ceil((from - st) / WEEK) * WEEK; t < to; t += WEEK) {
      if (taken.has(`${s.trainer_id}|${t}`)) { skipped++; continue; }
      rows.push({ src: s, id: randomUUID(), start: t, rid, rule });
    }
  }
  rows.sort((a, b) => a.start - b.start);
  console.log(`Уже существуют (пропущено): ${skipped}`);
  console.log(`К вставке: ${rows.length}` + (rows.length ? ` (с ${fmt(rows[0].start)} по ${fmt(rows[rows.length - 1].start)} МСК)` : ''));
  if (dryRun || !rows.length) {
    if (dryRun) console.log('--dry-run: ничего не записано');
    return;
  }

  const now = Date.now();
  const utf8 = (v: unknown) => TypedValues.utf8(String(v));
  const optUtf8 = (v: unknown) => (v == null ? TypedValues.optionalNull(Types.UTF8) : TypedValues.optional(utf8(v)));
  for (let off = 0; off < rows.length; off += BATCH) {
    const batch = rows.slice(off, off + BATCH);
    const values: string[] = [];
    const p: Record<string, Ydb.ITypedValue> = {};
    batch.forEach((r, i) => {
      const s = r.src;
      const cols: Record<string, Ydb.ITypedValue> = {
        id: utf8(r.id),
        type: utf8(s.type),
        discipline: utf8(s.discipline),
        difficulty: utf8(s.difficulty),
        trainer_id: utf8(s.trainer_id),
        venue_id: utf8(s.venue_id),
        title: utf8(s.title),
        description: optUtf8(s.description),
        start_time: TypedValues.uint64(r.start),
        duration_minutes: TypedValues.uint32(Number(s.duration_minutes)),
        capacity: TypedValues.uint32(Number(s.capacity)),
        spots_taken: TypedValues.uint32(0),
        city: utf8(s.city),
        price: TypedValues.uint64(Number(s.price)),
        status: utf8('active'),
        created_at: TypedValues.uint64(now),
        recurrence_id: utf8(r.rid),
        recurrence_rule: utf8(r.rule),
      };
      values.push('(' + Object.keys(cols).map((c) => `$${c}_${i}`).join(',') + ')');
      for (const [c, v] of Object.entries(cols)) p[`$${c}_${i}`] = v;
    });
    const columns = Object.keys(p).filter((k) => k.endsWith('_0')).map((k) => k.slice(1, -2)).join(',');
    await execQuery(driver, `UPSERT INTO sessions (${columns}) VALUES ${values.join(',')};`, p);
    console.log(`Вставлено ${off + batch.length}/${rows.length}`);
  }
}

main()
  .catch((e) => { console.error(e); process.exitCode = 1; })
  .finally(() => closeDriver());
