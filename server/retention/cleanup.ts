import type { Database } from '../db/pool.js';
import { RECEIPT_RETENTION_DAYS, SESSION_RETENTION_DAYS } from '../reports/definitions.js';

/** Upper bound per table per pass, so cleanup never holds a long transaction. */
export const CLEANUP_BATCH_SIZE = 10_000;

/**
 * Deletes expired rows in bounded batches. Larger backlogs drain over several passes.
 * Unfinished sessions with recent activity are kept even when they are old.
 */
export async function cleanupExpired(db: Database, now = new Date()) {
  const receipts = await db.query(
    `DELETE FROM event_receipts WHERE ctid IN (
       SELECT ctid FROM event_receipts
       WHERE received_at < $1::timestamptz - make_interval(days => $2)
       LIMIT $3
     )`,
    [now, RECEIPT_RETENTION_DAYS, CLEANUP_BATCH_SIZE],
  );
  const sessions = await db.query(
    `DELETE FROM sessions WHERE ctid IN (
       SELECT ctid FROM sessions
       WHERE started_at < $1::timestamptz - make_interval(days => $2)
         AND (ended OR last_event_at IS NULL OR last_event_at < $1::timestamptz - interval '2 minutes')
       LIMIT $3
     )`,
    [now, SESSION_RETENTION_DAYS, CLEANUP_BATCH_SIZE],
  );
  const logins = await db.query('DELETE FROM user_sessions WHERE expires_at < $1', [now]);

  return {
    receipts: receipts.rowCount ?? 0,
    sessions: sessions.rowCount ?? 0,
    logins: logins.rowCount ?? 0,
  };
}
