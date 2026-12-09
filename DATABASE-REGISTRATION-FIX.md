# EduTrack database registration fix

This update hardens the school-administrator registration path without changing the existing account flow or school subscription model.

## Changes
- Adds idempotent compatibility migrations for fields used by `school_subscriptions`, so older installations gain fields required by school registration and subscription administration.
- Adds a unique school lookup index for subscription records.
- Configures PostgreSQL connection timeout, idle timeout, keep-alive, and a configurable pool size.
- Improves registration failure logs with PostgreSQL code, table, column, and constraint metadata while keeping sensitive database details out of the public response.
- Expands the database error mapping for common schema/constraint/type failures.
- Fixes Render `PORT` numeric parsing.

## Verification
- `node --check server/src/index.js` passed.
- `node --check server/src/db.js` passed.
- A production frontend build could not be completed in this environment because the Vite dependency was not installed; `npm install` did not finish before the environment timeout.
- Live PostgreSQL migration and real account creation still require deployment to the configured Render database. This ZIP does not claim that the live database has been tested.

## Deploy
Deploy this source to the existing EduTrack Render web service. Confirm the service uses the intended PostgreSQL `DATABASE_URL` from the EduTrack database. On startup, `initDb()` runs the compatibility migrations before the API begins listening. Then check `/api/health` and attempt one new school registration. If startup reports a migration or permission error, use the detailed Render log entry to identify the exact database object that needs attention.
