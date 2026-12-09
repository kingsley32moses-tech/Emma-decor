# Acedia Round 25 — account security and completion groundwork

## Implemented in this build
- Added an additive `users.session_version` migration and password-history table.
- Added an authenticated password-change endpoint requiring the current password.
- New passwords must be at least 10 characters and no more than 72 UTF-8 bytes and cannot match the current password or the five most recently stored password hashes.
- Password changes increment the account session version. Older signed-in sessions are rejected on their next authenticated API request; the current browser receives a fresh token so it can continue.
- Added a responsive password-change form to Settings with confirmation, progress, success and error feedback.
- TelcoMW payment work remains present but is not being enabled or treated as production-ready. Payment configuration and live checkout testing remain on hold.

## Data and compatibility
- All database changes are additive. Existing account rows receive `session_version = 0`.
- Existing password hashes are unchanged until a user chooses to change their password.
- Existing sessions issued before this migration remain valid with version 0 until a password change occurs.
- No school data, user accounts, uploads, subscription records or payment records are deleted.

## Verification
- Run `npm run audit` for source-level assertions.
- Run `node --check server/src/auth.js`, `node --check server/src/index.js`, `node --check server/src/db.js`, and `node --check scripts/source-audit.mjs`.
- This build has not been tested against a live PostgreSQL database or in a real browser. The Vite production build must be run after dependencies are installed; password changes and multi-session revocation require an integration test before launch.
