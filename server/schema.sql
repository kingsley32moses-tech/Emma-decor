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
