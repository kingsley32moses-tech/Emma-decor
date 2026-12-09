# Acedia Round 26 — deployment reliability hardening

Date: 7 December 2026

## Changes
- Added graceful process shutdown for `SIGTERM` (Render deploy/restart) and `SIGINT` (local stop). The HTTP server stops accepting new requests, idle keep-alive connections are closed, active requests are allowed to complete, and the PostgreSQL pool is closed after the server drains. A 10-second safety timeout prevents a stuck shutdown from hanging indefinitely.
- Bounded `PG_POOL_MAX` to an integer from 1 to 50. Missing or invalid values use the safe default of 10.
- Added two source-audit assertions for the pool bound and shutdown lifecycle.

## Compatibility and safety
- No API routes, user-facing workflows, database tables, or existing records were changed.
- No database migration is required.
- No deployment was performed. TelcoMW/PayPal configuration remains on hold.

## Verification
- `node --check server/src/index.js` — passed.
- `node --check server/src/db.js` — passed.
- `node --check server/src/auth.js` and `node --check scripts/source-audit.mjs` — passed.
- `npm run audit` — passed all 162 static source assertions; this is not a live server or database integration test.
- Frontend JSX parsing via the globally available TypeScript compiler — passed without diagnostics.
- Frontend production build and live Render shutdown behavior remain unverified because project dependencies could not be installed in the prior environment and no deployment was authorized.
