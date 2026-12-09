# Emma's Decor MW v14 — Account and session reliability

## Business-owner account repair
- Reconciles `ADMIN_EMAIL` with an existing user record instead of only creating an admin when the email is absent. An existing customer/staff record with the configured owner email is promoted in place to `admin` with `['*']` permissions.
- Applies the configured `ADMIN_PASSWORD` when it differs from the stored password and revokes previous sessions when owner access or credentials change.
- Preserves existing records and avoids creating duplicate owner accounts. `ADMIN_NAME` is optional and existing names are preserved when it is not configured.
- Prevents the owner profile form from changing the primary owner email independently of Render's `ADMIN_EMAIL` setting.

## Persistent sessions
- Adds `emma_sessions` to PostgreSQL. Only SHA-256 hashes of bearer tokens are stored.
- Production sessions survive Render restarts and expire after 30 days by default; `SESSION_TTL_DAYS` can be set from 1 to 90.
- Local development retains the in-memory session fallback. Existing V13 in-memory sessions cannot be migrated, so users may need to sign in once after the V14 deployment; user and event records are preserved.
- Adds expiry/user indexes and removes expired sessions at startup.

## Reliability
- Uses Render's forwarded client IP for rate limiting when running on Render.
- Prunes stale in-memory rate-limit buckets when the map grows.
- Updates `/api/health` version to 6.
- No destructive data migration or changes to the existing `emma_app_state` JSONB payload.

## Important boundaries
- This release does not solve multi-instance concurrency for the single JSONB application-state record. Keep one Render instance.
- Email verification, password reset, secure HttpOnly cookie migration, and full production workflow tests remain future work.
- Deployment must have the correct `ADMIN_EMAIL` and a strong `ADMIN_PASSWORD` (at least 16 characters in production).
