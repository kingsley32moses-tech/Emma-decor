# School administration integrity — Round 37

## Changes
- Class rosters count enrolled students only, not staff or other account types.
- Parent class visibility now requires the linked child to be a student in the same school as the verified guardian link.
- Class creation trims and bounds class names (100 characters) and year groups (60 characters), rejects non-text year groups, and blocks case-insensitive duplicate class names within a school.
- School account creation validates name, email and password types/lengths, normalizes email, and rejects malformed or unsafe class identifiers before querying the database.
- Class assignment remains restricted to classes belonging to the authenticated school.

## Verification
- `npm run audit`: source audit and role-workflow audit passed.
- Server and audit-script syntax checks, frontend JSX parsing, and ZIP integrity checks are run for this round.
- No live PostgreSQL/API/browser test or deployment is claimed.
