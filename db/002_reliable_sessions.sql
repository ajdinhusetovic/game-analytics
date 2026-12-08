ALTER TABLE sessions ADD COLUMN IF NOT EXISTS last_event_at timestamptz;
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS last_received_at timestamptz;
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS joined_at timestamptz;
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS timestamp_quality text NOT NULL DEFAULT 'legacy';
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();
-- Existing last_seen_at was receipt time. Do not represent it as a trusted gameplay timestamp.
UPDATE sessions SET last_received_at=last_seen_at WHERE last_received_at IS NULL;
ALTER TABLE event_receipts DROP CONSTRAINT IF EXISTS event_receipts_pkey;
ALTER TABLE event_receipts ADD COLUMN IF NOT EXISTS universe_id text NOT NULL DEFAULT 'legacy';
ALTER TABLE event_receipts ADD COLUMN IF NOT EXISTS environment text NOT NULL DEFAULT 'legacy';
ALTER TABLE event_receipts ADD PRIMARY KEY(universe_id,environment,event_id);
CREATE INDEX IF NOT EXISTS session_activity ON sessions(universe_id,environment,last_event_at DESC) WHERE NOT ended;
CREATE INDEX IF NOT EXISTS session_browse ON sessions(universe_id,environment,started_at DESC,session_id DESC);
CREATE TABLE IF NOT EXISTS collection_metadata (
 universe_id text NOT NULL,environment text NOT NULL,tracking_since timestamptz NOT NULL,
 PRIMARY KEY(universe_id,environment)
);
ALTER TABLE collection_metadata ENABLE ROW LEVEL SECURITY;
