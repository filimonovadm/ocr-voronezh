import { Driver, TypedData, TypedValues } from 'ydb-sdk';
import { normalizeRows } from './helpers';

// Waitlisted bookings are never counted in sessions.spots_taken (see routes/bookings.ts),
// so promoting one to "booked" has to increment spots_taken by one.
const WAITLIST_SCAN_LIMIT = 500;

export async function promoteOldestWaitlisted(
  driver: Driver,
  sessionId: string,
  maxToPromote: number
): Promise<number> {
  if (maxToPromote <= 0) return 0;

  return driver.tableClient.withSession(async (session) => {
    const result = await session.executeQuery(
      `SELECT id FROM bookings
       WHERE session_id = $sid AND status = "waitlisted"
       ORDER BY created_at ASC
       LIMIT ${WAITLIST_SCAN_LIMIT};`,
      { $sid: TypedValues.utf8(sessionId) }
    );

    const rs = result.resultSets[0];
    const rows = rs
      ? normalizeRows(TypedData.createNativeObjects(rs) as Record<string, unknown>[])
      : [];

    const toPromote = rows.slice(0, maxToPromote);
    if (!toPromote.length) return 0;

    for (const row of toPromote) {
      await session.executeQuery('UPDATE bookings SET status = "booked" WHERE id = $bid;', {
        $bid: TypedValues.utf8(String(row.id)),
      });
    }

    await session.executeQuery(
      'UPDATE sessions SET spots_taken = spots_taken + $n WHERE id = $sid;',
      { $sid: TypedValues.utf8(sessionId), $n: TypedValues.uint32(toPromote.length) }
    );

    return toPromote.length;
  });
}
