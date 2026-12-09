-- Emma's Decor MW application state store.
-- The JSONB payload preserves the current application's data model while moving
-- durable storage to PostgreSQL. A later normalized migration can split entities
-- into dedicated tables without losing the existing records.
CREATE TABLE IF NOT EXISTS emma_app_state (
  state_key text PRIMARY KEY,
  payload jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT NOW()
);

-- The Express backend connects with the database owner credentials.
-- Enable RLS so the table is not exposed through Supabase's public Data API.
ALTER TABLE emma_app_state ENABLE ROW LEVEL SECURITY;


-- Persistent login sessions. Only SHA-256 token hashes are stored.
CREATE TABLE IF NOT EXISTS emma_sessions (
  token_hash char(64) PRIMARY KEY,
  user_id text NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS emma_sessions_user_id_idx ON emma_sessions(user_id);
CREATE INDEX IF NOT EXISTS emma_sessions_expires_at_idx ON emma_sessions(expires_at);
ALTER TABLE emma_sessions ENABLE ROW LEVEL SECURITY;
