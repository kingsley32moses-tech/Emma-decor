# EduTrack — Five-phase implementation and launch readiness

This release strengthens the existing EduTrack implementation. It does not create a second app, replace the PostgreSQL schema, change account roles, or migrate data to a new database.

## Phase 1 — Student and teacher learning

Existing modules retained: student study room and study history; assignments with class targeting and scheduled publication; student submissions; teacher marking and feedback; multiple-choice quizzes and automatic marking; learning materials and teacher/admin reports.

Acceptance checks:
- Student A can see only their own submissions, quiz attempts and study records.
- Teacher A can create work only for classes in their own school and review only that school's submissions.
- Draft/scheduled work is not visible to students before its publication time.
- A student can submit an assignment and receive teacher feedback.
- Quiz scores are calculated on the server, not trusted from the browser.

## Phase 2 — Parent portal and school administration

Existing modules retained: membership applications and approval; student admissions; teacher profiles; class transfers; examinations and subject results; verified guardian links; school documents; attendance and timetables.

Acceptance checks:
- A parent sees only children with a verified guardian link in the same school.
- Parents/students cannot see unpublished examination results.
- Teachers can mark attendance only for students in their school.
- Admission, transfer, exam and guardian actions are tested with two different school tenants.

## Phase 3 — Analytics, library and communication

Existing modules retained: school reports; community announcements; groups; events; permitted direct messages; in-app notifications; library catalogue, issue/return and loan history.

Acceptance checks:
- All community, notification and library queries are scoped to the authenticated school.
- Students and parents cannot access staff-only library circulation controls.
- Returning a book updates the available-copy count exactly once.
- Notification inbox and read state are private to the recipient.

## Phase 4 — Finance and EduTrack subscriptions

Existing modules retained: school fee structures; student fee ledgers; instalment schedules; manual payment records; expense records; separate EduTrack school subscription records; platform-owner verification/activation console.

Important boundary: school fee records and manual receipts are not payment processing. EduTrack subscription verification is also manual in this release. No bank, card, PayPal or mobile-money transaction is collected or verified by the application.

Acceptance checks:
- School A cannot read or change School B's fee records, expenses or subscription.
- A school subscription remains pending until the platform owner verifies payment and activates it.
- Expired/suspended schools cannot access paid school workspaces.
- The platform-owner token cannot access school-level APIs.

## Phase 5 — Security, database and launch

This source update adds request throttling to public school registration, independent-account registration and school membership applications. Existing sign-in throttling, JWT role checks, school-scoped queries, audit events, upload size/type limits, security response headers, database health check and startup environment checks remain in place.

### Required staging test before real student records

1. Take a database backup and verify that a restore can be completed into a separate staging database.
2. Deploy to staging with its own `DATABASE_URL`, `JWT_SECRET`, `CLIENT_ORIGIN` and persistent `UPLOAD_DIR`.
3. Create two unrelated school tenants (School A and School B).
4. Create separate admin, teacher, student and parent accounts in each school.
5. Attempt cross-school reads and writes for students, assignments, attendance, exams, guardian links, fees, documents, messages, notifications and library loans. Every cross-school attempt must be denied or return no record.
6. Test registration, login, expired JWT, inactive subscription, approved/rejected membership applications and platform-owner access.
7. Test uploads with allowed file types, disallowed file types and files over 15 MB. File malware scanning is not included; do not treat MIME/extension filtering as antivirus protection.
8. Test desktop and mobile navigation, assignment submission, marking, parent overview and admin finance pages.
9. Review logs for errors, verify `/api/health`, and confirm uploads persist after a redeploy.
10. Only promote to production after backup/restore, authorization and data-isolation tests pass.

### Render environment checklist

- `DATABASE_URL`: complete PostgreSQL connection string, not the Supabase Project URL.
- `JWT_SECRET`: random secret of at least 32 characters.
- `CLIENT_ORIGIN`: exact deployed EduTrack origin (no trailing slash; comma-separated origins only if intentionally supported).
- `UPLOAD_DIR`: path on the Render persistent disk, for example `/var/data/uploads`.
- `PLATFORM_ADMIN_EMAIL` and `PLATFORM_ADMIN_PASSWORD_HASH`: owner credentials; store only a bcrypt hash, never a plain password.
- `PORT`: do not manually set it in Render; Render supplies the numeric port.

Run `npm run preflight` to validate environment-variable presence and URL formatting without printing secrets. It does not prove that the database password is correct or that PostgreSQL is reachable. `/api/health` checks live database connectivity after the server starts.

## Known launch limitations

- Database-backed multi-tenant authorization tests have not been run as part of this source package; complete them against staging.
- File malware scanning/antivirus is not included.
- Email, SMS and push notification delivery are not configured; notifications are in-app.
- Password reset and formal data-retention workflows are not included.
- Backups must be configured and restore-tested in the chosen PostgreSQL provider.
- School fees and platform subscriptions are manually recorded/verified; payment gateway integration is not included.
- The current rate limits are in-memory and appropriate only for the current single web instance. Use a shared store before horizontal scaling.
