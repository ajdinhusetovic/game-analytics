import type { Environment, Range, SessionPage, SessionStatus } from '../../shared/contracts.js';
import type { Database } from '../db/pool.js';
import { rangeBounds, rangeDays, withStatus } from './definitions.js';
import { SESSION_COLUMNS, toSession } from './rows.js';

export type BrowseOptions = {
  range: Range;
  status: 'all' | SessionStatus;
  search: string;
  limit: number;
  cursor?: string;
};

/**
 * Keyset pagination cursor. It pins the browse window (`asOf`) so later pages do not shift
 * as new sessions arrive, and it is bound to the filters that produced it.
 */
type Cursor = { scope: string; from: string; asOf: string; lastTime: string; lastId: string };

export class InvalidCursor extends Error {
  constructor() {
    super('Invalid cursor');
  }
}

const CURSOR_LIFETIME_MS = 86_400_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isTimestamp = (value: unknown) =>
  typeof value === 'string' && Number.isFinite(Date.parse(value));

function decodeCursor(value: string, scope: string, range: Range, now: Date): Cursor {
  let cursor: Cursor;
  try {
    cursor = JSON.parse(Buffer.from(value, 'base64url').toString());
  } catch {
    throw new InvalidCursor();
  }
  const valid =
    cursor?.scope === scope &&
    [cursor.from, cursor.asOf, cursor.lastTime].every(isTimestamp) &&
    UUID.test(cursor.lastId) &&
    Date.parse(cursor.asOf) <= +now + 1000 &&
    Date.parse(cursor.asOf) >= +now - CURSOR_LIFETIME_MS &&
    Date.parse(cursor.from) === Date.parse(cursor.asOf) - rangeDays(range) * 86_400_000;
  if (!valid) throw new InvalidCursor();
  return cursor;
}

const encodeCursor = (cursor: Cursor) => Buffer.from(JSON.stringify(cursor)).toString('base64url');

/** Status filters, matching `sessionStatus()` in definitions.ts. `$4` is the window end. */
const STATUS_FILTER = `
  (
    $6 = 'all'
    OR ($6 = 'Completed' AND ended)
    OR ($6 = 'Active' AND NOT ended AND timestamp_quality = 'reported'
        AND last_event_at >= $4::timestamptz - interval '2 minutes')
    OR ($6 = 'Interrupted' AND NOT ended AND (
        last_event_at IS NULL
        OR timestamp_quality = 'legacy'
        OR last_event_at < $4::timestamptz - interval '2 minutes'))
  )`;

export async function browseSessions(
  db: Database,
  universeId: string,
  environment: Environment,
  options: BrowseOptions,
  now = new Date(),
): Promise<SessionPage> {
  const scope = JSON.stringify([
    universeId,
    environment,
    options.range,
    options.status,
    options.search,
  ]);
  const cursor = options.cursor ? decodeCursor(options.cursor, scope, options.range, now) : null;
  const from = cursor ? new Date(cursor.from) : rangeBounds(options.range, now).from;
  const asOf = cursor ? new Date(cursor.asOf) : now;

  const filter = `
    universe_id = $1 AND environment = $2
    AND started_at >= $3 AND started_at < $4 AND created_at <= $4
    AND ($5 = '' OR position(lower($5) IN lower(player_id || ' ' || session_id::text)) > 0)
    AND ${STATUS_FILTER}`;
  const args: unknown[] = [universeId, environment, from, asOf, options.search, options.status];

  const count = await db.query<{ n: number }>(
    `SELECT COUNT(*)::int AS n FROM sessions WHERE ${filter}`,
    args,
  );

  let after = '';
  if (cursor) {
    args.push(cursor.lastTime, cursor.lastId);
    after = `AND (started_at, session_id) < ($${args.length - 1}::timestamptz, $${args.length}::uuid)`;
  }
  args.push(options.limit + 1);
  const rows = await db.query(
    `SELECT ${SESSION_COLUMNS}
     FROM sessions
     WHERE ${filter} ${after}
     ORDER BY started_at DESC, session_id DESC
     LIMIT $${args.length}`,
    args,
  );

  const sessions = rows.rows.map(toSession);
  const page = sessions.slice(0, options.limit);
  const last = page.at(-1);
  const hasMore = sessions.length > options.limit;

  return {
    items: page.map((session) => withStatus(session, asOf)),
    total: count.rows[0].n,
    asOf: asOf.toISOString(),
    limit: options.limit,
    nextCursor:
      hasMore && last
        ? encodeCursor({
            scope,
            from: from.toISOString(),
            asOf: asOf.toISOString(),
            lastTime: last.startedAt,
            lastId: last.sessionId,
          })
        : null,
  };
}
