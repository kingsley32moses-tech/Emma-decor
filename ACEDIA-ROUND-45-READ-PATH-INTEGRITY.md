# Acedia Round 45 — Read-path integrity

## Changes
- Attendance register class labels are now resolved with both class ID and school ID. This keeps the register consistent with the same-school student scope already applied to attendance records.
- The legacy `/api/operations/fees` endpoint now joins only same-school accounts whose role is `student`, and resolves class labels within that same school. This aligns its read contract with `/api/finance/fees`.
- Added static role-workflow regression checks for both read paths.

## Verification
- `npm run audit` — run for this round; results recorded in the release summary.
- JavaScript syntax and JSX parser checks — run for this round.
- ZIP integrity — run for this round.

Static checks do not replace live PostgreSQL, authenticated API, or browser workflow testing.
