# Acedia

Acedia is a standalone, multi-school learning platform designed for school deployment on Render. It is completely separate from NicheFlow: it has its own code, database, accounts, visual identity and deployment configuration.

## Current functionality

- School registration and login with JWT authentication and school-scoped data access.
- Role-aware workspaces for school administrators, teachers and students.
- Class creation and student/teacher account management.
- Assignments with class targeting, due dates and scheduled publication. Scheduled work becomes visible in the student workspace at its publication time; the workspace refreshes periodically while open.
- Student assignment submissions and teacher marking/feedback.
- Teacher-created multiple-choice quizzes (up to 30 questions, 2–6 options per question), automatic marking, student results and retakes.
- Learning-material uploads with school, class or private visibility rules.
- In-app PDF and DOCX reading, PDF first-page cover thumbnails, optional Word-document cover images, and recognisable image/file cards in the student library.
- In-app PDF and image reader, plain-text preview, and download fallback for Word/other supported files.
- Study-session logs, daily focused-time summaries, understanding ratings and reflections.
- Teacher/admin reporting with student averages, highest/lowest assessment results, number of assessments and recorded study time.
- PostgreSQL schema initialization and additive migrations for the new assessment/scheduling tables and columns.
- Render Blueprint with PostgreSQL and a persistent disk for uploaded files.

## Important production notes

This is a functional release candidate, not a certified school information system. It includes verified parent-child linking, in-app notifications, school-scoped audit events, attendance, academic administration, finance records, library circulation and platform subscription administration. Before using real student records, complete the two-tenant authorization tests and backup/restore checks in `FIVE-PHASE-IMPLEMENTATION-AND-LAUNCH.md`. File malware scanning/antivirus, password reset, formal data-retention workflows and email/SMS/push delivery are not included. Notifications are in-app only. Student fee and Acedia subscription records are manually maintained; the application does not process or verify bank/mobile-money payments.

The Render Blueprint uses a persistent disk for uploaded files because the ordinary service filesystem is ephemeral. A single-service persistent disk is not a substitute for scalable private object storage. File type and size filters are not antivirus protection. Do not upload sensitive official records until storage access, backup, retention and security controls have been reviewed.

Scheduled assignments are released automatically inside the student workspace based on their `publish_at` time. This implementation does not send email, SMS or push notifications.

## Local setup

1. Install Node.js 20+ and PostgreSQL.
2. Copy `.env.example` to `.env` in the project root and set `DATABASE_URL` and a long random `JWT_SECRET`.
3. Optionally set `UPLOAD_DIR` to a durable local directory.
4. Run `npm install`.
5. Run `npm run preflight` to check environment-variable formatting (it does not test database credentials).
6. Run `npm run dev`.
7. Open `http://localhost:5173`.

The server initializes the required tables and additive schema changes on startup. API runs on port 10000 by default.

## Render deployment

1. Push this folder to its own GitHub repository.
2. In Render, choose **New + → Blueprint** and select the Acedia repository.
3. Review the web service, PostgreSQL database and persistent disk created by `render.yaml`.
4. After Render creates the service URL, update `CLIENT_ORIGIN` to that exact URL if necessary.
5. Deploy and check the service logs and `/api/health` endpoint.
6. Create a school account, then test admin, teacher and student workflows using separate accounts before onboarding a school.

## API additions

- `GET/POST /api/quizzes`
- `POST /api/quizzes/:id/attempt`
- `GET /api/quiz-results`
- `GET /api/reports`
- `GET /api/materials/:id/view`
- `GET /api/materials/:id/download`

## First account

Use the public **Create school account** flow. This creates a school and its first school-admin user. The administrator can create classes and teacher/student accounts from the school workspace.

## School community features
The authenticated school workspace includes a school feed, audience-targeted announcements, school groups, a shared events calendar, internal direct messaging and editable school profile details. Community data is scoped to the authenticated `school_id`. Students and parents can message school administrators and teachers; student-to-student direct messaging is not enabled in this release. The database tables are created additively by `initDb()`.

### Public school discovery
The public directory is available from the sign-in screen and the authenticated workspace. School pages use shareable paths in the form `/schools/:slug`. Administrators maintain the listing in **School Profile**, including location, education level, programmes, facilities, admissions, achievements and optional cover image URL. Set **Show this school in public discovery** to control listing visibility.

Prospective students, parents/guardians, teachers and staff can submit a membership application from a school's public page. Applicants choose their password at application time, but the account is not created until an administrator approves the application in **Membership Requests**. Approved accounts are created inside that school's tenant; rejected applications do not create accounts. If an email is used by more than one school, sign in with the school's profile slug as the school code.


## School operations update

This release adds school-scoped attendance registers, an administrator-only fee ledger with manual payment recording, and class timetable management. The fee ledger is an internal record-keeping tool; it does not process or verify online payments. New tables are created additively by the existing database initializer.

### New API routes
- `GET/POST /api/operations/attendance` — teachers and administrators can view and mark attendance for students belonging to their school.
- `GET/POST /api/operations/fees` — administrators can create and view fee records for their own students.
- `POST /api/operations/fees/:id/record-payment` — administrators can record an amount received against a fee record.
- `GET/POST /api/operations/timetable` — teachers can view their school's timetable; administrators can create entries.

Before production use, apply the additive schema migration against a backup of the production database, verify the frontend build in the deployment environment, and test role restrictions using separate school accounts.

## Academic administration

The Academic Administration workspace is available to school administrators and includes student admission records, teacher profiles, class transfers, examinations and subject results, guardian links, and school document uploads. These routes use the authenticated school ID for tenant isolation. Parent/student report-card access is restricted to published examinations and verified guardian links.

Before production deployment, run the application against a staging PostgreSQL database first so the additive `initDb()` migrations can be verified. Confirm `UPLOAD_DIR` is on persistent storage for uploaded school documents; Render ephemeral disks do not preserve files across redeploys unless a persistent disk is configured. Verify backups and restore procedures before storing official student records.

## Latest source hardening notes — 26 November 2026

The latest source audit aligns read and send permissions for direct messages, prevents students/parents from reading draft examination results, rejects invalid attendance dates and timetable times, avoids approving membership requests when account creation collides, and removes uploaded files if their database insert fails. The health endpoint now checks PostgreSQL connectivity. Startup now requires `DATABASE_URL` and a `JWT_SECRET` of at least 32 characters.

These are source-level changes, not a substitute for database-backed tests. Tenant isolation still needs to be tested with at least two independent school accounts across every feature. Database foreign keys are not yet composite school-scoped constraints, so the API-level school filters and authorization checks must be verified in staging before real student records are used.

## Extended school operations (November 2026)

The current source includes a verified-parent portal, in-app notification inbox, finance planning/expense records, and a library catalogue with loan/return tracking. School administrators can create fee plans and record school expenses; existing fee records remain the ledger of amounts billed and payments manually recorded by the school. These features do not collect money or verify bank/mobile-money transactions.

Parents can view a child's attendance, fee balance, assignments, study history and published exam results only after a school administrator verifies the guardian relationship. Students can view only their own portal overview. Notifications are in-app only; email, SMS and push delivery are not configured. Administrative write requests are logged to a school-scoped audit table.

New API groups include `/api/portal`, `/api/notifications`, `/api/finance`, `/api/library` and `/api/audit-events`. Library loans are issued and returned by authorized school staff, and inventory counts are updated transactionally.

### Recent operations additions
School administrators can apply a fee structure to all students or a selected class to create individual fee ledger records. Teachers and administrators can issue and return library books from the Library Circulation workspace. Students receive in-app notifications for immediately published assignments and marked submissions. These features remain internal school records and do not constitute payment processing or external messaging.


### School-controlled fee plans and instalments
Each school controls its own student fees independently of the Acedia subscription charged to the school. Administrators can create fee structures, apply them to a class or all students, create a custom equal-instalment schedule for an individual fee (2–24 instalments with a school-selected first due date and interval), record full or partial payments with method/date/reference, and review payment history and outstanding balances. Parent/student portal fee views include instalment due dates and status. These are school accounting records: Acedia does not collect, transfer, or verify money and does not connect to a bank or mobile-money provider.


## Acedia platform subscription
The platform subscription is paid by each school to Acedia and is separate from school-owned student fees. New school registrations are pending until the platform owner manually verifies payment and activates access. The owner console is available at `/platform-admin`. Configure `PLATFORM_ADMIN_EMAIL` and `PLATFORM_ADMIN_PASSWORD_HASH` as Render environment variables. Generate a bcrypt hash after installing dependencies with:

```bash
node --input-type=module -e "import bcrypt from 'bcryptjs'; console.log(await bcrypt.hash(process.argv[1], 12));" 'replace-with-a-strong-password'
```

Store only the resulting hash in `PLATFORM_ADMIN_PASSWORD_HASH`; do not put the plain password in GitHub, ZIP files, or frontend code. The console supports manual payment verification and subscription activation/renewal/suspension. It does not connect to mobile-money or bank payment APIs.

## Five-phase release and launch checks

See `FIVE-PHASE-IMPLEMENTATION-AND-LAUNCH.md` for the student/teacher, parent/administration, analytics/library/communication, finance/subscription, and security/database acceptance checks. Complete the staging tenant-isolation and backup/restore tests before using real student data.

## Teacher & School Management Upgrade

The Teacher and School Admin workspaces include a dedicated **Gradebook & Exams** page. Teachers can create examinations and enter marks for students within their assigned classes; school administrators can additionally publish or complete examinations. Existing attendance, timetable, admissions, teacher-profile, finance and academic administration tools are reused rather than duplicated. See `TEACHER-SCHOOL-MANAGEMENT-UPGRADE-ROUND-1.md` for scope and remaining phases.


### Round 34 update
Report-card endpoints reject malformed student identifiers and retain role-specific visibility: students see their own card, parents need a verified guardian link, teachers need an assigned class, and only published examination results are returned. Examination scheduling validates real YYYY-MM-DD calendar dates and bounded titles.
