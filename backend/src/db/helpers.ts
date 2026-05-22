import { Driver, TypedData, TableSession, Ydb } from 'ydb-sdk';
import Long from 'long';

type IQueryParams = Record<string, Ydb.ITypedValue>;

export async function executeQuery(
  driver: Driver,
  query: string,
  params?: IQueryParams
): Promise<TypedData[][]> {
  return driver.tableClient.withSession(async (session) => {
    const result = await session.executeQuery(query, params);
    return result.resultSets.map((rs) => TypedData.createNativeObjects(rs));
  });
}

export async function queryRows(
  driver: Driver,
  query: string,
  params?: IQueryParams
): Promise<Record<string, unknown>[]> {
  return driver.tableClient.withSession(async (session) => {
    const result = await session.executeQuery(query, params);
    const rs = result.resultSets[0];
    if (!rs) return [];
    const raw = TypedData.createNativeObjects(rs) as Record<string, unknown>[];
    return normalizeRows(raw);
  });
}

export async function execQuery(
  driver: Driver,
  query: string,
  params?: IQueryParams
): Promise<void> {
  await driver.tableClient.withSession(async (session) => {
    await session.executeQuery(query, params);
  });
}

function normalizeValue(v: unknown): unknown {
  if (v === null || v === undefined) return v;
  if (Long.isLong(v)) return (v as Long).toNumber();
  if (typeof v === 'object' && !Array.isArray(v)) {
    const obj = v as Record<string, unknown>;
    if ('low' in obj && 'high' in obj && 'unsigned' in obj) {
      return Long.fromBits(obj.low as number, obj.high as number, obj.unsigned as boolean).toNumber();
    }
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(obj)) {
      const cleanKey = key.includes('.') ? key.split('.').slice(1).join('.') : key;
      out[cleanKey] = normalizeValue(val);
    }
    return out;
  }
  return v;
}

export function normalizeRows(rows: Record<string, unknown>[]): Record<string, unknown>[] {
  return rows.map((row) => normalizeValue(row) as Record<string, unknown>);
}

export async function executeTransaction(
  driver: Driver,
  fn: (session: TableSession) => Promise<void>
): Promise<void> {
  return driver.tableClient.withSession(async (session) => {
    const txMeta = await session.beginTransaction({ serializableReadWrite: {} });
    const txId = txMeta.id!;
    try {
      await fn(session);
      await session.commitTransaction({ txId });
    } catch (err) {
      await session.rollbackTransaction({ txId });
      throw err;
    }
  });
}
