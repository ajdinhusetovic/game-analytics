import type { Batch } from '../../shared/contracts.js';
import { transaction, type Database } from '../db/pool.js';

/** An event's player, server or place differs from the session it claims to belong to. */
export class SessionConflict extends Error {
  constructor() {
    super('Session identity does not match');
  }
}

/**
 * Upserts one session from one event. Every column only moves forward (earliest start,
 * latest event, largest elapsed time, ended once ended), so delayed, repeated or
 * out-of-order events cannot reopen a completed session or make old gameplay look live.
 */
const UPSERT_SESSION = `
  INSERT INTO sessions (
    session_id, universe_id, environment, player_id, place_id, server_id,
    started_at, last_seen_at, last_event_at, last_received_at,
    elapsed_seconds, ended, joined_at, timestamp_quality, created_at
  )
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $8, $9, $10, $11, $12, 'reported', $9)
  ON CONFLICT (universe_id, environment, session_id) DO UPDATE SET
    started_at = COALESCE(
      sessions.joined_at, EXCLUDED.joined_at, LEAST(sessions.started_at, EXCLUDED.started_at)
    ),
    joined_at = COALESCE(sessions.joined_at, EXCLUDED.joined_at),
    last_event_at = GREATEST(sessions.last_event_at, EXCLUDED.last_event_at),
    last_seen_at = GREATEST(sessions.last_seen_at, EXCLUDED.last_seen_at),
    last_received_at = GREATEST(sessions.last_received_at, EXCLUDED.last_received_at),
    elapsed_seconds = GREATEST(sessions.elapsed_seconds, EXCLUDED.elapsed_seconds),
    ended = sessions.ended OR EXCLUDED.ended,
    timestamp_quality = 'reported'
  WHERE sessions.player_id = EXCLUDED.player_id
    AND sessions.place_id = EXCLUDED.place_id
    AND sessions.server_id = EXCLUDED.server_id
  RETURNING session_id`;

/**
 * Stores a validated batch in one transaction. Each event ID is recorded as a receipt
 * first, so retried uploads are counted as duplicates instead of being applied twice.
 */
export async function writeBatch(db: Database, batch: Batch, now: Date) {
  // A stable lock order prevents deadlocks between concurrent batches.
  const events = [...batch.events].sort(
    (a, b) => a.sessionId.localeCompare(b.sessionId) || a.eventId.localeCompare(b.eventId),
  );

  const inserted = await transaction(db, async (client) => {
    let count = 0;
    for (const event of events) {
      const receipt = await client.query(
        `INSERT INTO event_receipts (universe_id, environment, event_id, received_at)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT DO NOTHING
         RETURNING event_id`,
        [batch.universeId, batch.environment, event.eventId, now],
      );
      if (!receipt.rowCount) continue;

      const joinedAt = event.type === 'join' ? event.occurredAt : null;
      // A heartbeat or leave without its join still implies when the visit began.
      const inferredStart = new Date(
        Date.parse(event.occurredAt) - event.elapsedSeconds * 1000,
      ).toISOString();

      const session = await client.query(UPSERT_SESSION, [
        event.sessionId,
        batch.universeId,
        batch.environment,
        event.playerId,
        batch.placeId,
        batch.serverId,
        joinedAt ?? inferredStart,
        event.occurredAt,
        now,
        event.elapsedSeconds,
        event.type === 'leave',
        joinedAt,
      ]);
      if (!session.rowCount) throw new SessionConflict();
      count++;
    }

    if (count) {
      await client.query(
        `INSERT INTO collection_metadata (universe_id, environment, tracking_since)
         VALUES ($1, $2, $3)
         ON CONFLICT DO NOTHING`,
        [batch.universeId, batch.environment, now],
      );
    }
    return count;
  });

  return { inserted, duplicates: batch.events.length - inserted };
}
