import type { Environment, Metrics, Overview, Range } from '../../shared/contracts.js';
import { transaction, type Database } from '../db/pool.js';
import { dataQuality, emptyMetrics, rangeBounds, withStatus } from './definitions.js';
import { SESSION_COLUMNS, toSession } from './rows.js';

/**
 * Aggregates for one window. `$5` is "now". Durations only use completed visits; a visit
 * is live when it is unfinished and its latest gameplay event is under two minutes old.
 */
const AGGREGATES = `
  COUNT(*) FILTER (WHERE ended)::int AS "completedSessions",
  AVG(elapsed_seconds) FILTER (WHERE ended)::float8 AS "averageSeconds",
  percentile_cont(0.5) WITHIN GROUP (ORDER BY elapsed_seconds)
    FILTER (WHERE ended)::float8 AS "medianSeconds",
  100.0 * COUNT(*) FILTER (WHERE ended AND elapsed_seconds < 60)
    / NULLIF(COUNT(*) FILTER (WHERE ended), 0)::float8 AS "shortSessionPercent",
  COUNT(*) FILTER (
    WHERE NOT ended
      AND last_event_at >= $5::timestamptz - interval '2 minutes'
      AND timestamp_quality = 'reported'
  )::int AS "activeSessions",
  COUNT(*) FILTER (
    WHERE NOT ended AND (
      last_event_at IS NULL
      OR last_event_at < $5::timestamptz - interval '2 minutes'
      OR timestamp_quality = 'legacy'
    )
  )::int AS "interruptedSessions"`;

function toMetrics(row?: Metrics & { current: boolean }): Metrics {
  if (!row) return emptyMetrics();
  const { current: _period, ...metrics } = row;
  return metrics;
}

/** Builds the dashboard overview for one game and environment, from one consistent snapshot. */
export async function getOverview(
  db: Database,
  universeId: string,
  environment: Environment,
  range: Range,
  now = new Date(),
): Promise<Overview> {
  const { from, to, previousFrom } = rangeBounds(range, now);
  const scope = [universeId, environment];

  return transaction(db, async (client) => {
    await client.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');

    const periods = await client.query<Metrics & { current: boolean }>(
      `SELECT started_at >= $6::timestamptz AS current, ${AGGREGATES}
       FROM sessions
       WHERE universe_id = $1 AND environment = $2 AND started_at >= $3 AND started_at < $4
       GROUP BY current`,
      [...scope, previousFrom, to, now, from],
    );
    const current = periods.rows.find((row) => row.current);
    const previous = periods.rows.find((row) => !row.current);

    // Live players are independent of the selected window: a long visit may have started earlier.
    const health = await client.query<{
      live: number;
      received: Date | null;
      event: Date | null;
      legacy: number;
    }>(
      `SELECT
         COUNT(DISTINCT player_id) FILTER (
           WHERE NOT ended
             AND timestamp_quality = 'reported'
             AND last_event_at >= $3::timestamptz - interval '2 minutes'
         )::int AS live,
         MAX(last_received_at) AS received,
         MAX(last_event_at) AS event,
         COUNT(*) FILTER (WHERE timestamp_quality = 'legacy' AND started_at >= $4)::int AS legacy
       FROM sessions
       WHERE universe_id = $1 AND environment = $2`,
      [...scope, now, previousFrom],
    );

    const metadata = await client.query<{ tracking_since: Date }>(
      'SELECT tracking_since FROM collection_metadata WHERE universe_id = $1 AND environment = $2',
      scope,
    );

    const unit = range === '24h' ? 'hour' : 'day';
    const buckets = await client.query<{ bucket: Date; joins: number }>(
      `WITH counts AS (
         SELECT date_trunc('${unit}', started_at AT TIME ZONE 'UTC') AT TIME ZONE 'UTC' AS bucket,
                COUNT(*)::int AS joins
         FROM sessions
         WHERE universe_id = $1 AND environment = $2 AND started_at >= $3 AND started_at < $4
         GROUP BY 1
       ),
       ticks AS (
         SELECT generate_series(
           date_trunc('${unit}', $3::timestamptz AT TIME ZONE 'UTC') AT TIME ZONE 'UTC',
           date_trunc('${unit}', $4::timestamptz AT TIME ZONE 'UTC') AT TIME ZONE 'UTC',
           interval '1 ${unit}'
         ) AS bucket
       )
       SELECT ticks.bucket, COALESCE(counts.joins, 0)::int AS joins
       FROM ticks LEFT JOIN counts USING (bucket)
       ORDER BY ticks.bucket`,
      [...scope, from, to],
    );

    const recent = await client.query(
      `SELECT ${SESSION_COLUMNS}
       FROM sessions
       WHERE universe_id = $1 AND environment = $2 AND started_at >= $3 AND started_at < $4
       ORDER BY started_at DESC, session_id DESC
       LIMIT 25`,
      [...scope, from, to],
    );

    const { live, received, event, legacy } = health.rows[0];
    const trackingSince = metadata.rows[0]?.tracking_since.toISOString() ?? null;
    return {
      ...toMetrics(current),
      livePlayers: live,
      sessions: recent.rows.map((row) => withStatus(toSession(row), now)),
      trend: buckets.rows.map((row) => ({ hour: row.bucket.toISOString(), joins: row.joins })),
      lastReceivedAt: received?.toISOString() ?? null,
      lastEventAt: event?.toISOString() ?? null,
      generatedAt: now.toISOString(),
      range,
      period: { from: from.toISOString(), to: to.toISOString() },
      previous: toMetrics(previous),
      quality: dataQuality(trackingSince, legacy, previousFrom, now),
    };
  });
}
