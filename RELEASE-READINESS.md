# EduTrack release readiness audit

Audit date: 27 November 2026

## Implemented in this source package
- Multi-school registration/login with JWT authentication and school-scoped API queries.
- School administrator, teacher, student and parent roles.
- Classes, student/teacher records, assignments, submissions, quizzes and marking.
- Learning materials, study logs and teacher/admin learning reports.
- School community feed, announcements, groups, events and internal messaging.
- Public school directory/profile and membership applications with approval.
- Attendance, manual fee ledger/payment recording and timetable.
- Academic administration: admissions, teacher profiles, class transfers, exams/results, verified guardian links and school documents.
- Verified-parent child overview with attendance, fee balances, assignments, study activity and published results.
- In-app notifications with read state and school-scoped recipients.
- Finance foundations: fee structures/plans, collections/outstanding summary and expense register.
- Library catalogue and transactional issue/return workflow with inventory counts.
- School-scoped audit events for successful authenticated write requests.
- Render Blueprint, PostgreSQL setup and persistent upload disk configuration.

## Not implemented / not proven complete
- EduTrack platform-owner console for school subscription claims, manual WhatsApp payment verification, activation, renewals, expiry, suspension and revenue history.
- Automated recurring fee billing, invoices/statements, budgets, accounting reconciliation and integrated payment processing.
- Email/SMS/push notification delivery and notification preference management; notifications are in-app only.
- Full public-school website CMS with rich media galleries, staff directory and configurable admissions forms.
- School marketplace, seller accounts, payment-provider onboarding, order management, refunds and payouts.
- Full online learning/course authoring, transport management, advanced analytics and certificates.
- Password reset, malware scanning, formal data-retention controls and verified backup/restore operations.
- Comprehensive automated API, browser end-to-end, payment, accessibility and multi-school tenant-isolation tests.

## Source-only verification
- Server JavaScript syntax checked with `node --check`.
- Frontend JSX parsed with the installed TypeScript compiler (no diagnostics).
- ZIP integrity checked for the delivered source archive.

## Not run
- Dependency installation (intentionally left to the project owner).
- Vite production build, live PostgreSQL migrations, API integration tests, two-school tenant-isolation tests, browser end-to-end tests or Render deployment.

## Production warning
Do not enter real student records or accept live school subscriptions until security/privacy review, tenant-isolation tests, backup/restore verification and staging deployment checks are completed. The platform-owner subscription console and marketplace are not included in this release.

## Additional workflow notes (27 November 2026)
- Fee plans can now be applied to students in the whole school or a selected class. The operation creates individual fee records and skips matching existing entries; verify the generated records before collecting money.
- Teachers and administrators can issue a catalogue book to a same-school student or teacher and record returns. Inventory changes are transactional.
- Immediate assignment publication and marking now create in-app student notifications. Scheduled assignments do not notify early; scheduled-release notification automation is still outstanding.
- Platform-owner subscription activation, school marketplace checkout, payment-provider webhooks, external email/SMS/push delivery and password recovery remain unimplemented. They require a separate secure platform-operator setup and provider credentials; do not treat manual fee records as payment verification.


## School fee arrangements clarification
The platform's subscription charged to a school is separate from the fees that school sets for its own students. School administrators can define fee structures, apply charges to classes or all students, schedule instalments per student fee, record partial/full payments and review transaction history. This is a manual ledger only; online payment collection, provider webhooks and automatic bank/mobile-money reconciliation are not implemented.


## Platform subscription administration (source implemented; deployment configuration required)
- New schools receive a pending EduTrack platform subscription at MWK 200,000 per month. This is the platform fee paid by the school, not a fee charged to the school's students.
- Platform owner console is available at `/platform-admin`, using a separate email and bcrypt password hash configured in `PLATFORM_ADMIN_EMAIL` and `PLATFORM_ADMIN_PASSWORD_HASH`.
- The owner can review schools, manually verify and record WhatsApp/offline payments, set subscription periods, activate, mark past-due, suspend, cancel and renew access.
- School administrators can view their own subscription status and verified payment history. Non-active/expired schools are restricted to identity and subscription-status access until the platform owner reactivates them.
- Existing school rows receive a pending subscription record through an additive startup migration.
- This is manual payment verification only; no mobile-money/bank gateway or webhook is connected.

## Launch blockers that remain
- Configure the platform-owner credentials securely in Render. Generate the password hash with the installed `bcryptjs` package; never store the owner's plain password in source or frontend files.
- Complete dependency installation, production build and PostgreSQL migration tests.
- Test subscription gating, payment verification, renewal and expiry with at least two separate test schools.
- Complete a role/tenant isolation security review, file-upload malware controls, password reset, rate limiting and audit-log reliability review.
- Verify backups and restoration, live Render health, persistent uploads and mobile/desktop browser flows before onboarding schools.
- Visual approval still requires screenshots/browser review of the complete deployed site; source inspection alone does not prove the design quality.


## Hosting configuration note
The Render Blueprint now specifies a paid PostgreSQL plan (`0.5c-1g`) rather than the Free database. Render Free Postgres expires after 30 days and has no backups, so it is not suitable for real school records. Confirm the paid database and storage charges in Render before syncing the Blueprint. The app's persistent upload disk is separate from database storage.

## Role-based onboarding update (2026-11-27)
- [x] Public entry now asks users to choose School administrator, Teacher/staff, Student, or Parent/guardian.
- [x] School administrator setup captures institution profile and operational priorities.
- [x] Student, teacher and parent setup captures role-specific details and submits a membership application to a selected school.
- [x] Membership remains approval-gated using the existing school administrator workflow.
- [x] Parent child-record access remains protected by the existing verified guardian-link requirement.
- [ ] Verify all registration flows against a live PostgreSQL deployment and confirm the additive migrations run successfully.
- [ ] Run a complete frontend production build after dependencies are installed in the deployment environment.


## Public entry and onboarding update — 27 November 2026
- `/` is the public marketing homepage only; it contains clear Get started and Log in actions and no embedded account form.
- `/get-started` is the separate role-selection and tailored registration journey.
- `/sign-in` is the separate existing-account sign-in page.
- `/schools` is the separate public school directory.
- Verify these four routes on the deployed Render service and complete one test for each role before production launch.
- A successful frontend build and live database registration test have not been confirmed in this environment.

## Public homepage refinement — 2026-11-28
The public homepage now has a product-led structure: hero, illustrative dashboard preview, feature/value explanation, role-specific entry points, onboarding steps, school directory promotion and final CTA. The preview is explicitly labelled illustrative and contains no claim to be live customer data. Existing routes and backend interfaces were not changed.

Validation performed for this update: backend JavaScript syntax checks passed; source-level checks confirmed the new homepage sections and existing onboarding route are present; ZIP integrity checked after packaging. The frontend production build was not verified because dependency installation timed out and the local environment did not have Vite available. Re-run `npm install` and `npm run build` in the deployment environment before release.

## Exam result integrity update — 7 December 2026 (Round 33)
- Exam result entry/editing now requires the examination to remain in draft status; published and completed exams reject further result changes.
- The exam row is locked in the same transaction as result validation and saving to prevent a concurrent publication/edit race.
- Result input validation rejects blank or non-numeric values and invalid identifiers while preserving numeric-string compatibility with the existing form.
- Static regression checks cover these safeguards. Live PostgreSQL concurrency tests and authenticated browser workflows remain outstanding.

## Round 42 verification status

Static source and role-workflow audits passed (190 and 48 checks). Server, database and audit-script syntax checks and frontend JSX parsing passed. Live PostgreSQL, browser end-to-end, production build, payment-provider and deployment tests have not been run.
