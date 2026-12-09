import pg from 'pg';

const { Pool } = pg;
const sourceUrl = process.env.SOURCE_DATABASE_URL;
const targetUrl = process.env.DATABASE_URL;
if (!sourceUrl || !targetUrl) {
  throw new Error('Set SOURCE_DATABASE_URL (old PostgreSQL) and DATABASE_URL (Supabase) before running this migration.');
}
if (sourceUrl === targetUrl) throw new Error('Source and target database URLs must be different.');

const ssl = { rejectUnauthorized: false };
const source = new Pool({ connectionString: sourceUrl, ssl, max: 1, connectionTimeoutMillis: 15000 });
const target = new Pool({ connectionString: targetUrl, ssl, max: 1, connectionTimeoutMillis: 15000 });
let targetClient;
const emptyState = {
  users: [], events: [], catalogue: [], inventory: [], quotes: [],
  messages: [], notifications: [], audit: []
};

try {
  const sourceResult = await source.query("SELECT payload FROM emma_app_state WHERE state_key='primary'");
  if (!sourceResult.rowCount) throw new Error('No primary application state row was found in the source database. Nothing was copied.');
  const payload = { ...emptyState, ...(sourceResult.rows[0].payload || {}) };
  for (const key of Object.keys(emptyState)) {
    if (!Array.isArray(payload[key])) throw new Error(`Source data is invalid: ${key} is not an array.`);
  }

  await target.query(`CREATE TABLE IF NOT EXISTS emma_app_state (
    state_key text PRIMARY KEY,
    payload jsonb NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT NOW()
  )`);
  await target.query('ALTER TABLE emma_app_state ENABLE ROW LEVEL SECURITY');
  targetClient = await target.connect();
  await targetClient.query('BEGIN');
  const existing = await targetClient.query("SELECT payload FROM emma_app_state WHERE state_key='primary' FOR UPDATE");
  if (existing.rowCount) {
    const current = { ...emptyState, ...(existing.rows[0].payload || {}) };
    const hasData = Object.values(current).some(value => Array.isArray(value) && value.length > 0);
    if (hasData) throw new Error('Supabase already contains application records. Migration stopped to prevent overwriting them.');
  }

  await targetClient.query(
    `INSERT INTO emma_app_state (state_key,payload,updated_at)
     VALUES ('primary',$1::jsonb,NOW())
     ON CONFLICT (state_key) DO UPDATE SET payload=EXCLUDED.payload,updated_at=NOW()`,
    [JSON.stringify(payload)]
  );
  await targetClient.query('COMMIT');
  console.log('Migration copied the application state to Supabase.');
  for (const key of Object.keys(emptyState)) console.log(`${key}: ${payload[key].length} records`);
  console.log('Keep the source database unchanged until the Supabase deployment and data checks are complete.');
} catch (error) {
  if (targetClient) { try { await targetClient.query('ROLLBACK'); } catch {} }
  throw error;
} finally {
  targetClient?.release();
  await Promise.all([source.end(), target.end()]);
}
