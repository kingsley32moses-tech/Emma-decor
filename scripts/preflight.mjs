#!/usr/bin/env node
// Safe Render/local configuration check. Never prints secrets or full URLs.
const failures = [];
const warnings = [];
const databaseUrl = process.env.DATABASE_URL || "";
const jwtSecret = process.env.JWT_SECRET || "";
const rawPort = String(process.env.PORT || "").trim();

if (!databaseUrl) {
  failures.push("DATABASE_URL is missing.");
} else {
  try {
    const parsed = new URL(databaseUrl);
    if (!['postgres:', 'postgresql:'].includes(parsed.protocol)) failures.push("DATABASE_URL must use postgres:// or postgresql://.");
    if (!parsed.hostname) failures.push("DATABASE_URL is missing its database host.");
    if (!parsed.username) failures.push("DATABASE_URL is missing its database username.");
    if (!parsed.pathname || parsed.pathname === "/") failures.push("DATABASE_URL is missing its database name.");
    if (!parsed.password) warnings.push("DATABASE_URL has no password component; confirm that this provider does not require one.");
    if (/%(?![0-9a-fA-F]{2})/.test(parsed.username) || /%(?![0-9a-fA-F]{2})/.test(parsed.password)) failures.push("DATABASE_URL contains an incomplete percent-encoding sequence. URL-encode reserved password characters.");
    console.log(`Database URL: format looks valid (host ${parsed.hostname}, database ${parsed.pathname.slice(1) || "unspecified"}); credentials hidden.`);
  } catch {
    failures.push("DATABASE_URL is not a valid URL. Copy the complete PostgreSQL connection string, not the Supabase Project URL.");
  }
}
if (jwtSecret.length < 32) failures.push("JWT_SECRET must contain at least 32 characters.");
else console.log("JWT_SECRET: present and long enough; value hidden.");
if (rawPort && (!/^\d+$/.test(rawPort) || Number(rawPort) < 1 || Number(rawPort) > 65535)) warnings.push("PORT is not a valid TCP port. Remove a manually-created PORT variable in Render and let Render supply it.");
else if (rawPort) console.log(`PORT: valid TCP port ${rawPort}.`);
if (process.env.NODE_ENV === "production" && !process.env.CLIENT_ORIGIN) warnings.push("CLIENT_ORIGIN is missing; production browser requests may be blocked by CORS.");
if (process.env.NODE_ENV === "production" && !process.env.UPLOAD_DIR) warnings.push("UPLOAD_DIR is not set; uploads may be lost when the Render instance is replaced.");
for (const warning of warnings) console.warn(`WARNING: ${warning}`);
for (const failure of failures) console.error(`ERROR: ${failure}`);
if (failures.length) process.exit(1);
console.log("Acedia environment preflight passed. This checks configuration format only; it does not connect to PostgreSQL or test credentials.");
