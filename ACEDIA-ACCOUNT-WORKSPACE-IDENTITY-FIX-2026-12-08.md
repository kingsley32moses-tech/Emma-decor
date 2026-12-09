# Acedia account/workspace identity correction — 8 December 2026

## Confirmed issue
The signed-in sidebar always labelled the active account as `School workspace`, including independent personal accounts and student, parent, and teacher accounts. This made different account types appear to be school accounts even where the stored role and independent-school flag were different.

The identity endpoint also omitted `schools.is_independent`, so the client could not reliably distinguish a personal learning space from a school tenant after restoring a session or signing in.

## Changes
- `/api/auth/me` now returns the authoritative `is_independent` flag from the joined school row.
- `/api/auth/login` returns that same flag so fresh login state is immediately accurate.
- Independent registration response includes `is_independent: true` in its user object.
- Sidebar context now labels independent accounts `Personal learning space`; school-linked students, parents, teachers and administrators receive role-appropriate workspace labels.
- Existing role values, school IDs, account records, authentication, school membership approvals, subscription enforcement and permission middleware remain unchanged.

## Important limitation
The current registration product still treats teachers as school-membership applicants; it does not offer a separately billed independent-teacher account flow. That requires a dedicated subscription and entitlement design and was not silently added as an unpaid bypass.

## Verification
- `node --check server/src/index.js`
- TypeScript JSX transpilation of `client/src/main.jsx`
- `node scripts/source-audit.mjs`
- `node scripts/role-workflow-audit.mjs`
- `node --test scripts/regression-bugs.test.mjs`

Static checks do not replace browser/device testing or a live PostgreSQL registration test. No existing accounts or database rows were modified, and no deployment was performed.
