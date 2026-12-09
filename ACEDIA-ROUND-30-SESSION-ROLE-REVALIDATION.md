# Acedia Round 30 — Live role revalidation

## Change

The authentication middleware now checks the account's current database role on every authenticated request, alongside the existing school membership and session-version checks. If a user's role changes while an old JWT is still valid, that token is rejected and the user must sign in again.

This closes a stale-permission window where a signed token could otherwise continue carrying an earlier role claim if an account role were changed without incrementing `session_version`. Platform-owner tokens retain their separate authentication path.

## Compatibility and data safety

- No database migration or data rewrite is required.
- Existing users and records are preserved.
- Existing valid sessions continue working while their live role matches the token.
- Sessions whose role no longer matches are intentionally invalidated.

## Verification

- Source audit: run `npm run audit`.
- Backend syntax: run `node --check server/src/auth.js` and `node --check server/src/index.js`.
- Frontend JSX parsing: run the repository's established TypeScript parser check.
- This is a source-level security improvement; live PostgreSQL/API tests and real account tests remain outstanding.
