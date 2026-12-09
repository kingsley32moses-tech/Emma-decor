import pg from 'pg';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const { Pool } = pg;
const here = path.dirname(fileURLToPath(import.meta.url));
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error('Set DATABASE_URL before running this migration.');
const source = process.env.DATA_DIR || path.join(here, 'data');
const file = path.join(source, 'store.json');
const pool = new Pool({ connectionString: databaseUrl, ssl: process.env.PGSSL === 'disable' ? false : { rejectUnauthorized: false } });
try {
  const raw = await fs.readFile(file, 'utf8');
  const payload = JSON.parse(raw);
  const allowed = ['users','events','catalogue','inventory','quotes','messages','notifications','audit'];
  for (const key of allowed) if (!Array.isArray(payload[key])) payload[key] = [];
  await pool.query(`CREATE TABLE IF NOT EXISTS emma_app_state (state_key text PRIMARY KEY,payload jsonb NOT NULL,updated_at timestamptz NOT NULL DEFAULT NOW())`);
  const existing = await pool.query("SELECT 1 FROM emma_app_state WHERE state_key='primary'");
  if (existing.rowCount) throw new Error('PostgreSQL already contains application data. Migration stopped to avoid overwriting it.');
  await pool.query("INSERT INTO emma_app_state (state_key,payload,updated_at) VALUES ('primary',$1::jsonb,NOW())", [JSON.stringify(payload)]);
  console.log('JSON store imported into PostgreSQL. Keep the original JSON backup until the new deployment is verified.');
} finally { await pool.end(); }
