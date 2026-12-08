BEGIN;
CREATE TABLE IF NOT EXISTS event_receipts (
 event_id uuid PRIMARY KEY, received_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS receipt_time ON event_receipts(received_at);
CREATE TABLE IF NOT EXISTS sessions (
 session_id uuid NOT NULL, universe_id text NOT NULL, environment text NOT NULL CHECK(environment IN ('studio','production')),
 player_id text NOT NULL, place_id text NOT NULL, server_id text NOT NULL,
 started_at timestamptz NOT NULL, last_seen_at timestamptz NOT NULL,
 elapsed_seconds integer NOT NULL CHECK(elapsed_seconds >= 0), ended boolean NOT NULL DEFAULT false,
 PRIMARY KEY(universe_id, environment, session_id)
);
CREATE INDEX IF NOT EXISTS session_project_time ON sessions(universe_id, environment, started_at DESC);
-- Backend-only tables. Browser clients must never query these directly.
ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE event_receipts ENABLE ROW LEVEL SECURITY;
COMMIT;
