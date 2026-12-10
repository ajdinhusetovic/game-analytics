import type {
  Batch,
  Session,
  Overview,
  Environment,
  Range,
  SessionPage,
} from '../shared/contracts.js';
import type { Pool, PoolClient } from 'pg';
import {
  bounds,
  days,
  metrics,
  quality,
  record,
  STALE_MS,
  RETENTION_DAYS,
  RECEIPT_RETENTION_DAYS,
} from './reporting.js';
export { STALE_MS } from './reporting.js';
export class SessionConflict extends Error {}
export function applyEvent(
  current: Session | undefined,
  batch: Batch,
  event: Batch['events'][number],
  now: Date,
): Session {
  if (
    current &&
    (current.playerId !== event.playerId ||
      current.serverId !== batch.serverId ||
      current.placeId !== batch.placeId)
  )
    throw new SessionConflict('Session identity does not match');
  const inferred = new Date(
    Date.parse(event.occurredAt) - event.elapsedSeconds * 1000,
  ).toISOString();
  const joinedAt = current?.joinedAt || (event.type === 'join' ? event.occurredAt : null);
  return {
    sessionId: event.sessionId,
    playerId: event.playerId,
    universeId: batch.universeId,
    placeId: batch.placeId,
    serverId: batch.serverId,
    environment: batch.environment,
    startedAt:
      joinedAt || (!current || inferred < current.startedAt ? inferred : current.startedAt),
    joinedAt,
    lastSeenAt:
      !current || event.occurredAt > current.lastSeenAt ? event.occurredAt : current.lastSeenAt,
    lastReceivedAt: now.toISOString(),
    createdAt: current?.createdAt || now.toISOString(),
    legacy: false,
    elapsedSeconds: Math.max(current?.elapsedSeconds || 0, event.elapsedSeconds),
    ended: Boolean(current?.ended || event.type === 'leave'),
  };
}
const columns = `session_id AS "sessionId",player_id AS "playerId",universe_id AS "universeId",place_id AS "placeId",server_id AS "serverId",environment,started_at AS "startedAt",last_event_at AS "lastSeenAt",last_received_at AS "lastReceivedAt",joined_at AS "joinedAt",elapsed_seconds AS "elapsedSeconds",ended,timestamp_quality='legacy' AS legacy,created_at AS "createdAt"`;
const mapRow = (row: any): Session => ({
  ...row,
  startedAt: new Date(row.startedAt).toISOString(),
  lastSeenAt: row.lastSeenAt ? new Date(row.lastSeenAt).toISOString() : new Date(0).toISOString(),
  lastReceivedAt: row.lastReceivedAt ? new Date(row.lastReceivedAt).toISOString() : undefined,
  joinedAt: row.joinedAt ? new Date(row.joinedAt).toISOString() : null,
  createdAt: new Date(row.createdAt).toISOString(),
});
const aggregate = `COUNT(*) FILTER (WHERE ended)::int AS "completedSessions",AVG(elapsed_seconds) FILTER(WHERE ended)::float8 AS "averageSeconds",percentile_cont(0.5) WITHIN GROUP(ORDER BY elapsed_seconds) FILTER(WHERE ended)::float8 AS "medianSeconds",100.0*COUNT(*) FILTER(WHERE ended AND elapsed_seconds<60)/NULLIF(COUNT(*) FILTER(WHERE ended),0)::float8 AS "shortSessionPercent",COUNT(*) FILTER(WHERE NOT ended AND last_event_at >= $5::timestamptz-interval '2 minutes' AND timestamp_quality='reported')::int AS "activeSessions",COUNT(*) FILTER(WHERE NOT ended AND (last_event_at IS NULL OR last_event_at < $5::timestamptz-interval '2 minutes' OR timestamp_quality='legacy'))::int AS "interruptedSessions"`;
export type Browse = {
  range: Range;
  status: 'all' | 'Active' | 'Completed' | 'Interrupted';
  search: string;
  limit: number;
  cursor?: string;
};
type Cursor = { from: string; asOf: string; lastTime: string; lastId: string; scope: string };
export class Store {
  memory = new Map<string, Session>();
  seen = new Map<string, number>();
  tracking = new Map<string, string>();
  constructor(public pool?: Pool) {}
  async ingest(batch: Batch, now = new Date()) {
    let inserted = 0;
    if (!this.pool) {
      for (const event of batch.events) {
        const receipt = `${batch.universeId}:${batch.environment}:${event.eventId}`;
        if (this.seen.has(receipt)) continue;
        const key = `${batch.environment}:${batch.universeId}:${event.sessionId}`;
        const session = applyEvent(this.memory.get(key), batch, event, now);
        this.memory.set(key, session);
        this.seen.set(receipt, +now);
        inserted++;
      }
      const scope = `${batch.universeId}:${batch.environment}`;
      if (inserted && !this.tracking.has(scope)) this.tracking.set(scope, now.toISOString());
      while (this.memory.size > 10000) this.memory.delete(this.memory.keys().next().value!);
      while (this.seen.size > 50000) this.seen.delete(this.seen.keys().next().value!);
    } else {
      const c = await this.pool.connect();
      try {
        await c.query('BEGIN');
        // Stable lock order also prevents cross-session batch deadlocks.
        for (const e of [...batch.events].sort(
          (a, b) => a.sessionId.localeCompare(b.sessionId) || a.eventId.localeCompare(b.eventId),
        )) {
          const receipt = await c.query(
            'INSERT INTO event_receipts(universe_id,environment,event_id,received_at) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING event_id',
            [batch.universeId, batch.environment, e.eventId, now],
          );
          if (!receipt.rowCount) continue;
          const s = applyEvent(undefined, batch, e, now);
          const result = await c.query(
            `INSERT INTO sessions(session_id,universe_id,environment,player_id,place_id,server_id,started_at,last_seen_at,last_event_at,last_received_at,elapsed_seconds,ended,joined_at,timestamp_quality,created_at)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$8,$9,$10,$11,$12,'reported',$9)
      ON CONFLICT(universe_id,environment,session_id) DO UPDATE SET
       started_at=COALESCE(sessions.joined_at,EXCLUDED.joined_at,LEAST(sessions.started_at,EXCLUDED.started_at)),
       joined_at=COALESCE(sessions.joined_at,EXCLUDED.joined_at),
       last_event_at=GREATEST(sessions.last_event_at,EXCLUDED.last_event_at),last_seen_at=GREATEST(sessions.last_seen_at,EXCLUDED.last_seen_at),
       last_received_at=GREATEST(sessions.last_received_at,EXCLUDED.last_received_at),
       elapsed_seconds=GREATEST(sessions.elapsed_seconds,EXCLUDED.elapsed_seconds),ended=sessions.ended OR EXCLUDED.ended,timestamp_quality='reported'
      WHERE sessions.player_id=EXCLUDED.player_id AND sessions.place_id=EXCLUDED.place_id AND sessions.server_id=EXCLUDED.server_id RETURNING session_id`,
            [
              s.sessionId,
              s.universeId,
              s.environment,
              s.playerId,
              s.placeId,
              s.serverId,
              s.startedAt,
              s.lastSeenAt,
              now,
              s.elapsedSeconds,
              s.ended,
              s.joinedAt,
            ],
          );
          if (!result.rowCount) throw new SessionConflict('Session identity does not match');
          inserted++;
        }
        if (inserted)
          await c.query(
            'INSERT INTO collection_metadata(universe_id,environment,tracking_since) VALUES($1,$2,$3) ON CONFLICT DO NOTHING',
            [batch.universeId, batch.environment, now],
          );
        await c.query('COMMIT');
      } catch (error) {
        await c.query('ROLLBACK');
        throw error;
      } finally {
        c.release();
      }
    }
    return { inserted, duplicates: batch.events.length - inserted };
  }
  async overview(
    universeId: string,
    environment: Environment,
    range: Range = '24h',
    now = new Date(),
  ): Promise<Overview> {
    const { from, to, previousFrom } = bounds(range, now);
    let current,
      previous,
      livePlayers,
      trend,
      lastReceivedAt: string | null,
      lastEventAt: string | null,
      trackingSince: string | null,
      legacySessions: number,
      sessions;
    if (this.pool) {
      const c = await this.pool.connect();
      try {
        await c.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
        const args = [universeId, environment, previousFrom, to, now];
        const report = await c.query(
          `SELECT started_at >= $6::timestamptz AS current,${aggregate} FROM sessions WHERE universe_id=$1 AND environment=$2 AND started_at >= $3 AND started_at < $4 GROUP BY current`,
          [...args, from],
        );
        current = report.rows.find((r) => r.current);
        previous = report.rows.find((r) => !r.current);
        const health = await c.query(
          `SELECT COUNT(DISTINCT player_id) FILTER(WHERE NOT ended AND timestamp_quality='reported' AND last_event_at >= $3::timestamptz-interval '2 minutes')::int AS live,MAX(last_received_at) AS received,MAX(last_event_at) AS event,COUNT(*) FILTER(WHERE timestamp_quality='legacy' AND started_at >= $4)::int AS legacy FROM sessions WHERE universe_id=$1 AND environment=$2`,
          [universeId, environment, now, previousFrom],
        );
        livePlayers = health.rows[0].live;
        lastReceivedAt = health.rows[0].received?.toISOString() || null;
        lastEventAt = health.rows[0].event?.toISOString() || null;
        legacySessions = health.rows[0].legacy;
        const meta = await c.query(
          'SELECT tracking_since FROM collection_metadata WHERE universe_id=$1 AND environment=$2',
          [universeId, environment],
        );
        trackingSince = meta.rows[0]?.tracking_since.toISOString() || null;
        const unit = range === '24h' ? 'hour' : 'day';
        const interval = range === '24h' ? '1 hour' : '1 day';
        const buckets = await c.query(
          `WITH counts AS (SELECT date_trunc('${unit}',started_at AT TIME ZONE 'UTC') AT TIME ZONE 'UTC' AS bucket,COUNT(*)::int AS joins FROM sessions WHERE universe_id=$1 AND environment=$2 AND started_at >= $3 AND started_at < $4 GROUP BY 1), ticks AS (SELECT generate_series(date_trunc('${unit}',$3::timestamptz AT TIME ZONE 'UTC') AT TIME ZONE 'UTC',date_trunc('${unit}',$4::timestamptz AT TIME ZONE 'UTC') AT TIME ZONE 'UTC',interval '${interval}') AS bucket) SELECT ticks.bucket,COALESCE(counts.joins,0)::int AS joins FROM ticks LEFT JOIN counts USING(bucket) ORDER BY ticks.bucket`,
          [universeId, environment, from, to],
        );
        trend = buckets.rows.map((row) => ({ hour: row.bucket.toISOString(), joins: row.joins }));
        const recent = await c.query(
          `SELECT ${columns} FROM sessions WHERE universe_id=$1 AND environment=$2 AND started_at >= $3 AND started_at < $4 ORDER BY started_at DESC,session_id DESC LIMIT 25`,
          [universeId, environment, from, to],
        );
        sessions = recent.rows.map((row) => record(mapRow(row), now));
        await c.query('COMMIT');
      } catch (error) {
        await c.query('ROLLBACK');
        throw error;
      } finally {
        c.release();
      }
    } else {
      const all = [...this.memory.values()].filter(
        (s) => s.universeId === universeId && s.environment === environment,
      );
      const within = (a: Date, b: Date) =>
        all.filter((s) => Date.parse(s.startedAt) >= +a && Date.parse(s.startedAt) < +b);
      const selected = within(from, to);
      current = metrics(selected, now);
      previous = metrics(within(previousFrom, from), now);
      livePlayers = new Set(
        all.filter((s) => record(s, now).status === 'Active').map((s) => s.playerId),
      ).size;
      trackingSince = this.tracking.get(`${universeId}:${environment}`) || null;
      legacySessions = all.filter(
        (s) => s.legacy && Date.parse(s.startedAt) >= +previousFrom,
      ).length;
      lastReceivedAt = all.reduce<string | null>(
        (v, s) => (s.lastReceivedAt && (!v || s.lastReceivedAt > v) ? s.lastReceivedAt : v),
        null,
      );
      lastEventAt = all.reduce<string | null>(
        (v, s) => (!s.legacy && (!v || s.lastSeenAt > v) ? s.lastSeenAt : v),
        null,
      );
      const interval = range === '24h' ? 3600000 : 86400000;
      const start = Math.floor(+from / interval) * interval;
      trend = Array.from({ length: Math.floor((+to - start) / interval) + 1 }, (_, i) => ({
        hour: new Date(start + i * interval).toISOString(),
        joins: selected.filter(
          (s) => Math.floor(Date.parse(s.startedAt) / interval) * interval === start + i * interval,
        ).length,
      }));
      sessions = selected
        .sort(
          (a, b) =>
            b.startedAt.localeCompare(a.startedAt) || b.sessionId.localeCompare(a.sessionId),
        )
        .slice(0, 25)
        .map((s) => record(s, now));
    }
    const empty = metrics([], now);
    return {
      ...empty,
      ...current,
      mode: this.pool ? 'postgres' : 'demo',
      livePlayers,
      sessions,
      trend,
      lastReceivedAt,
      lastEventAt,
      generatedAt: now.toISOString(),
      range,
      period: { from: from.toISOString(), to: to.toISOString() },
      previous: { ...empty, ...previous },
      quality: quality(trackingSince, legacySessions, previousFrom, now),
    };
  }
  async browse(
    universeId: string,
    environment: Environment,
    options: Browse,
    now = new Date(),
  ): Promise<SessionPage> {
    const scope = JSON.stringify([
      universeId,
      environment,
      options.range,
      options.status,
      options.search,
    ]);
    let from = bounds(options.range, now).from,
      asOf = now,
      cursor: Cursor | undefined;
    if (options.cursor) {
      try {
        cursor = JSON.parse(Buffer.from(options.cursor, 'base64url').toString());
        if (
          !cursor ||
          cursor.scope !== scope ||
          ![cursor.from, cursor.asOf, cursor.lastTime].every(
            (v) => typeof v === 'string' && Number.isFinite(Date.parse(v)),
          ) ||
          !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(cursor.lastId) ||
          Date.parse(cursor.asOf) > +now + 1000 ||
          Date.parse(cursor.asOf) < +now - 86400000 ||
          Date.parse(cursor.from) !== Date.parse(cursor.asOf) - days(options.range) * 86400000
        )
          throw Error();
        from = new Date(cursor.from);
        asOf = new Date(cursor.asOf);
      } catch {
        throw new Error('Invalid cursor');
      }
    }
    let items: Session[], total: number;
    if (this.pool) {
      const args: unknown[] = [universeId, environment, from, asOf, options.search, options.status];
      const filter = `universe_id=$1 AND environment=$2 AND started_at >= $3 AND started_at < $4 AND created_at <= $4 AND ($5='' OR position(lower($5) in lower(player_id||' '||session_id::text))>0) AND ($6='all' OR ($6='Completed' AND ended) OR ($6='Active' AND NOT ended AND timestamp_quality='reported' AND last_event_at >= $4::timestamptz-interval '2 minutes') OR ($6='Interrupted' AND NOT ended AND (last_event_at IS NULL OR timestamp_quality='legacy' OR last_event_at < $4::timestamptz-interval '2 minutes')))`;
      const count = await this.pool.query(
        `SELECT COUNT(*)::int AS n FROM sessions WHERE ${filter}`,
        args,
      );
      total = count.rows[0].n;
      const after = cursor ? ' AND (started_at,session_id)<($7::timestamptz,$8::uuid)' : '';
      if (cursor) args.push(cursor.lastTime, cursor.lastId);
      args.push(options.limit + 1);
      const rows = await this.pool.query(
        `SELECT ${columns} FROM sessions WHERE ${filter}${after} ORDER BY started_at DESC,session_id DESC LIMIT $${args.length}`,
        args,
      );
      items = rows.rows.map(mapRow);
    } else {
      const selected = [...this.memory.values()]
        .filter(
          (s) =>
            s.universeId === universeId &&
            s.environment === environment &&
            Date.parse(s.startedAt) >= +from &&
            Date.parse(s.startedAt) < +asOf &&
            (!s.createdAt || Date.parse(s.createdAt) <= +asOf) &&
            (!options.search ||
              `${s.playerId} ${s.sessionId}`
                .toLowerCase()
                .includes(options.search.toLowerCase())) &&
            (options.status === 'all' || record(s, asOf).status === options.status),
        )
        .sort(
          (a, b) =>
            b.startedAt.localeCompare(a.startedAt) || b.sessionId.localeCompare(a.sessionId),
        );
      total = selected.length;
      items = selected
        .filter(
          (s) =>
            !cursor ||
            s.startedAt < cursor.lastTime ||
            (s.startedAt === cursor.lastTime && s.sessionId < cursor.lastId),
        )
        .slice(0, options.limit + 1);
    }
    const more = items.length > options.limit;
    items = items.slice(0, options.limit);
    const last = items[items.length - 1];
    return {
      items: items.map((s) => record(s, asOf)),
      total,
      asOf: asOf.toISOString(),
      limit: options.limit,
      nextCursor:
        more && last
          ? Buffer.from(
              JSON.stringify({
                scope,
                from: from.toISOString(),
                asOf: asOf.toISOString(),
                lastTime: last.startedAt,
                lastId: last.sessionId,
              }),
            ).toString('base64url')
          : null,
    };
  }
  async cleanup(now = new Date()) {
    if (!this.pool) {
      for (const [id, time] of this.seen)
        if (time < +now - RECEIPT_RETENTION_DAYS * 86400000) this.seen.delete(id);
      for (const [id, s] of this.memory)
        if (Date.parse(s.startedAt) < +now - RETENTION_DAYS * 86400000) this.memory.delete(id);
      return;
    }
    // Bounded deletes. Subsequent hourly passes drain larger backlogs without a long transaction.
    await this.pool.query(
      "DELETE FROM event_receipts WHERE ctid IN (SELECT ctid FROM event_receipts WHERE received_at < $1::timestamptz-interval '2 days' LIMIT 10000)",
      [now],
    );
    await this.pool.query(
      "DELETE FROM sessions WHERE ctid IN (SELECT ctid FROM sessions WHERE started_at < $1::timestamptz-interval '90 days' AND (ended OR last_event_at IS NULL OR last_event_at < $1::timestamptz-interval '2 minutes') LIMIT 10000)",
      [now],
    );
  }
}
