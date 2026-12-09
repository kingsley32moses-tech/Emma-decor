# Acedia Round 35 — Parent portal relationship hardening

## Changes
- Parent child lists now join guardian links to a user account in the same school and require the linked account to have the `student` role.
- Parent overview requests reject non-positive, unsafe, or non-integer student identifiers.
- Parent overview authorization now confirms the verified guardian link and the same-school student account in one query before returning attendance, fees, assignments, published results, or study activity.
- Existing records and schema are unchanged; no migration is required.

## Verification
Static source audit and role-workflow audit results are recorded with the Round 35 build. These checks do not replace live PostgreSQL and browser testing.
