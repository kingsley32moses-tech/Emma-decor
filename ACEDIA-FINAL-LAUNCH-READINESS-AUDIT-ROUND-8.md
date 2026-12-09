# Acedia Final Launch-Readiness Audit — Round 8

Audit date: 5 December 2026  
Source: `Acedia-Discover-Compact-Category-Round-7.zip`  
Scope: source integrity, backend syntax, frontend syntax, stylesheets, imports, deployment configuration, and documented production readiness.

## Executive verdict

**Not approved for full public launch yet. Suitable for continued staging and a limited pilot only after the critical blockers below are resolved and verified.** This is a source-level audit. It is not a penetration test, live database audit, or browser end-to-end test.

## Checks performed

| Check | Result | Meaning |
|---|---|---|
| Source archive integrity | PASS | `unzip -t` reported no errors |
| Existing source audit | PASS — 140 assertions | Static assertions only; not API integration tests |
| Backend JavaScript syntax | PASS | All `server/src/*.js` and `scripts/*.mjs` passed `node --check` |
| Frontend JavaScript/JSX parsing | PASS — 10 files | TypeScript parser reported no parse diagnostics |
| CSS parsing | PASS — 13 files | PostCSS parser reported no parse errors |
| Relative imports | PASS | No missing relative imports found in parsed frontend files |
| Render/environment configuration | PARTIAL | Blueprint inspected; no live Render environment access |
| Environment preflight | PASS with dummy values | Format check only; no credentials printed or connection attempted |
| Production frontend build | NOT RUN / BLOCKED | Project dependencies are not installed; Vite is unavailable |
| PostgreSQL migration/startup | NOT RUN | No disposable or production database credentials supplied |
| Role and tenant isolation | NOT RUN | Requires multiple seeded school accounts and a running API |
| Browser/device QA | NOT RUN | No running app or browser test harness available |
| Backup and restore | NOT VERIFIED | No production backup or restore target supplied |
| Render deployment | NOT PERFORMED | No live service or data was changed |

## Configuration correction

The Render Blueprint previously hard-coded `CLIENT_ORIGIN=https://edutrack.onrender.com`. The current site screenshot shows a different Render hostname. A fixed hostname can cause cross-origin browser requests to be rejected if the frontend/API are served from a different origin.

Round 8 changes the Blueprint entry to `sync: false`, requiring the operator to set `CLIENT_ORIGIN` to the exact deployed browser origin if cross-origin requests are used. If the frontend and API are served from the same Render service/origin, same-origin requests do not require CORS. Do not enter a guessed hostname.

No database schema, existing records, credentials, upload files, or live Render settings were changed.

## Critical blockers before real school records

1. **Production build and dependency reproducibility** — install dependencies in a network-enabled environment, generate and commit a lockfile, and run the exact production build command.
2. **Database migration rehearsal** — restore a recent production backup into a separate staging database, run startup migrations there, and inspect migration logs and data integrity before production deployment.
3. **Tenant isolation** — test at least two schools with separate admin, teacher, student, and parent accounts. Attempt cross-school access to students, fees, grades, materials, documents, messages, notifications, and reports.
4. **Authentication and recovery** — implement and test a safe password reset/change workflow. Current source review did not find a complete self-service password recovery route.
5. **Upload safety** — file signature checks exist, but there is no malware scanning or complete archive/DOCX safety validation. Do not treat signature validation as malware protection.
6. **Rate limiting** — authentication and optional integration throttles use in-process memory. This is not shared across multiple instances and is not a substitute for edge/WAF protection.
7. **Backup and restore** — configure automated database backups and verify an actual restore. Separately verify persistent upload disk backup/retention; the upload disk is not the database backup.
8. **Platform-owner setup** — configure `PLATFORM_ADMIN_EMAIL` and a bcrypt `PLATFORM_ADMIN_PASSWORD_HASH` securely in Render, then test subscription activation/expiry using test schools. Never put the plain password in source control.
9. **Video service** — verify the production Jitsi configuration and a real teacher/student join flow. The default public meeting domain is not a guarantee of a production-secured deployment.
10. **Operational readiness** — establish support contact, incident response, data retention/deletion policy, privacy notice, school onboarding and staff training before onboarding schools.

## Important product limitations confirmed in the source's release notes

- School fee ledgers are manual; payment gateway processing and webhook reconciliation are not implemented.
- Notifications are in-app; automated email, SMS and push delivery are not implemented.
- The source release notes identify some advanced capabilities as incomplete, including marketplace workflows, full transport management, advanced analytics, and certificates.
- Internal navigation is not fully URL-addressable across every workspace; browser refresh/back behaviour should be checked page by page.
- Large frontend/backend source files and CSS cascade complexity remain maintainability risks.

## Recommended release gate

Do not use real student records or collect live school subscription payments until all critical blockers are closed. First deploy to a staging service with a restored copy of the database, run the full four-role/two-school test matrix, test uploads and video meetings, and obtain browser screenshots at phone/tablet/desktop widths. Only then approve a limited school pilot. Expand publicly after the pilot's defects are closed.

## Safety statement

This round made one deployment-template correction only. It did not deploy, migrate a live database, access Render secrets, change production configuration, or modify customer/school records.
