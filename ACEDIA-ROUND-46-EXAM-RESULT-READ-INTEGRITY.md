# Acedia Round 46 — Exam-result read integrity

## Changes
- The examination-results read endpoint now validates its route ID as a positive safe integer before querying PostgreSQL.
- Parent access to published examination results now requires the verified guardian link to resolve to an account that is still a student in the same school. This matches the parent report-card and portal relationship checks.
- Added regression checks to both static source-audit suites.

## Verification
- `npm run audit` — passed: 194 general source checks and 55 role-workflow checks.
- `node --check` — passed for the changed server and audit scripts.
- JSX parser check — recorded separately in the round release summary.
- ZIP integrity — recorded separately in the round release summary.

Static source checks do not replace authenticated API, PostgreSQL integration, browser, production-build, or deployment tests.
