import type { Session } from '../../shared/contracts.js';

/** Columns selected for a session row, aliased to the shared `Session` shape. */
export const SESSION_COLUMNS = `
  session_id AS "sessionId",
  player_id AS "playerId",
  universe_id AS "universeId",
  place_id AS "placeId",
  server_id AS "serverId",
  environment,
  started_at AS "startedAt",
  last_event_at AS "lastSeenAt",
  last_received_at AS "lastReceivedAt",
  joined_at AS "joinedAt",
  elapsed_seconds AS "elapsedSeconds",
  ended,
  timestamp_quality = 'legacy' AS legacy,
  created_at AS "createdAt"`;

type SessionRow = Omit<
  Session,
  'startedAt' | 'lastSeenAt' | 'lastReceivedAt' | 'joinedAt' | 'createdAt'
> & {
  startedAt: Date;
  lastSeenAt: Date | null;
  lastReceivedAt: Date | null;
  joinedAt: Date | null;
  createdAt: Date;
};

const iso = (value: Date | null) => (value ? value.toISOString() : null);

export function toSession(row: SessionRow): Session {
  return {
    ...row,
    startedAt: row.startedAt.toISOString(),
    // Legacy rows have no trusted gameplay timestamp.
    lastSeenAt: iso(row.lastSeenAt) ?? new Date(0).toISOString(),
    lastReceivedAt: iso(row.lastReceivedAt) ?? undefined,
    joinedAt: iso(row.joinedAt),
    createdAt: row.createdAt.toISOString(),
  };
}
