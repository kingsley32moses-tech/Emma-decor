# Additional eight-improvement release notes

This update builds on the existing five-phase source. It does not replace the database, authentication, school roles, or existing academic modules.

## Existing capabilities retained and surfaced
1. Timetable scheduling: existing School Operations timetable module remains the source of truth. Conflict detection still requires staging acceptance testing; do not assume it is enabled.
2. Report cards and academic records: existing examination/subject results and reports remain available. Validate term-specific export/print output in staging.
3. Attendance: existing dated attendance operations remain available. Verify parent notification behavior in staging.
4. School onboarding: the existing role-based, multi-step registration and membership-request flow is retained. School setup completion should be verified with a newly created staging tenant.
5. Platform monitoring: existing `/api/health` endpoint checks PostgreSQL with `SELECT 1`. Configure an external uptime monitor against this endpoint in Render or a monitoring provider; no external alert service is provisioned by this source update.
6. Help and support: added a public Help section to the homepage with getting-started, learning/teaching, and privacy/access guidance.
7. School demo and sales readiness: existing public school directory, role previews, and school registration CTAs remain the demonstration path. No fake demo credentials or fabricated school records are introduced.

## New low-bandwidth/offline enhancement
- Added a PWA manifest and a service worker for the public application shell and static assets.
- Navigation can fall back to the cached public app shell when offline after a successful visit.
- API requests, uploads and authenticated/private records are explicitly excluded from caching. This is not offline data entry or offline assignment submission.

## Required verification before production
- Build the client with `npm run build` in the normal Render build environment.
- Test PWA installation and offline shell on Android Chrome after first online visit.
- Confirm `/api/health` returns HTTP 200 with the production database connected.
- Test timetable conflicts, term report generation, attendance workflows and onboarding using staging school tenants.
- Configure external uptime alerts and a real support contact before inviting schools.
- Run backup/restore and cross-school authorization tests described in `FIVE-PHASE-IMPLEMENTATION-AND-LAUNCH.md`.
