# Acedia Round 49 — Health-check reliability

## Purpose
Ensure Render can distinguish a healthy API with a reachable PostgreSQL database from an API whose database dependency is unavailable.

## Change
- Wrapped the `/api/health` database probe in explicit error handling.
- Successful database probes continue to return HTTP 200 with the existing health payload.
- Failed database probes now return HTTP 503 with a minimal, non-sensitive unhealthy payload.
- Added source and role-workflow regression assertions for the failure response.

## Verification
- `npm run audit` must pass both static source suites.
- Server and audit scripts are syntax-checked.
- This does not replace an actual Render health-check or PostgreSQL outage test.
