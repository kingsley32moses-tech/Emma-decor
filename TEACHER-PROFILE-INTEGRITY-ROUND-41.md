# Acedia Round 41 — Teacher profile integrity

## Changes
- Teacher profile updates now reject malformed, zero, negative, unsafe, or non-numeric teacher IDs before querying PostgreSQL.
- Profile fields must be text; qualification, specialization, phone, and staff number are length-limited and trimmed before persistence.
- Employment dates must be real `YYYY-MM-DD` calendar dates when supplied.
- Updates can target only a teacher account in the authenticated administrator's own school; administrator accounts are no longer accepted as teacher-profile targets.
- Duplicate staff numbers are returned as HTTP 409 with a clear message. The existing school-scoped partial unique index remains the database-level protection.
- Existing profile fields and records are preserved. No schema migration was needed.

## Verification
- `npm run audit`: 187 source checks and 46 role-workflow checks passed.
- Server and audit scripts pass `node --check`.
- Frontend JSX parser and ZIP integrity checks are run as part of the round packaging.
- No live PostgreSQL, authenticated browser, or production build test is claimed in this round.
