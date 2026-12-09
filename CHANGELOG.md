## Round 30 — Live role revalidation (7 December 2026)

- Authentication now compares the JWT role claim with the current database role on every authenticated request.
- Stale sessions are rejected after an account role change, preventing old permissions from remaining active.
- Added a regression check to the role-workflow source audit.
- No schema migration or existing-record changes.

# Acedia Round 27 — school finance integrity (2026-12-07)

- Validate fee-plan dates, currency codes, and numeric amount bounds before database insertion.
- Include currency in fee-plan duplicate detection so cross-currency records do not suppress one another.
- Add regression checks for the finance safeguards.

# Acedia Round 26 — deployment reliability hardening (2026-12-07)

- Added graceful shutdown handling for Render deploys and process restarts. The API stops accepting new requests, closes idle keep-alive connections, allows active requests to finish, and then closes the PostgreSQL pool.
- Added a bounded PostgreSQL pool-size setting (`PG_POOL_MAX`, 1–50). Invalid values safely fall back to 10 connections rather than risking an invalid pool configuration.
- Extended the static source audit to assert both safeguards are present.

Verification: server JavaScript syntax checks passed and the source audit passed all 162 checks. Frontend JSX parsing passed. Full dependency installation, production build, live database testing and deployed shutdown behavior remain unverified; see `ACEDIA-ROUND-26-DEPLOYMENT-RELIABILITY.md`.

---

# Update — EduTrack independent visual identity refresh (2026-11-27)

- Rebuilt the public entry experience as an editorial, white-first school platform with a distinct blue identity.
- Replaced the abstract pale-green hero with an authentic classroom photograph, layered contrast, clearer value proposition and concise capability cues.
- Reworked school access into a focused onboarding panel with more legible form controls and clearer privacy language.
- Moved school discovery into its own full-width section below the primary hero and access experience.
- Applied a restrained blue accent system across navigation, buttons, learning surfaces and active states; EduTrack remains independent from NicheFlow.
- Hardened school registration input normalization and validation, added server-side diagnostics for failed database transactions, safe rollback handling and clearer conflict/setup error responses.
- Preserved the existing API routes, data model, role permissions, school subscription model and application architecture.

Verification: server JavaScript syntax checks passed. Frontend production build could not be run in this environment because Vite dependencies were not installed and package installation timed out. Registration still requires verification against the live Render database; deployment logs will now contain the underlying SQL error details if it fails again.

---

# EduTrack update notes

## Learning workspace expansion
- Added secure school-scoped multiple-choice quiz creation, student attempts, server-side automatic scoring and result views.
- Added scheduled assignment publication using a database timestamp; student access is withheld until the release time, and open workspaces refresh every minute.
- Added an authenticated inline reader for PDF, image and plain-text learning resources, plus download fallback for Word documents.
- Added school reporting for per-student assessment averages, best/lowest scores, assessment counts and logged study time.
- Added persistent Render disk configuration for uploaded files.
- Tightened private material listing so another school member cannot see private-library records.
- Fixed teacher directory query parameter handling and added student-only permission to record study sessions.
- Removed redundant recursive workspace postinstall command; npm workspaces already install workspace dependencies.

## Verification
- Node syntax checks pass for the server files.
- Frontend JSX transpilation/parser check passes.
- Full Vite production build was not run successfully in this environment because dependencies could not be installed before timeout (`vite: not found`). Run `npm install` then `npm run build` before production deployment.

## Release hardening pass
- Student assignment cards now display teacher feedback returned with the student's own assignment record.
- Assignment submissions reject blank answers and cap answer text at 20,000 characters.
- Assignment grading now validates finite numeric scores from 0 to 100 and caps feedback length.
- Rechecked server-side JavaScript syntax and required feature/API source markers.

## Remaining release gates
- Install dependencies and run the Vite production build in a network-enabled environment.
- Run database-backed integration tests against a disposable PostgreSQL database.
- Verify file upload, PDF reading, class visibility, student/teacher/admin permissions, scheduled release and grading on the deployed Render service.
- Complete a school privacy/security review before real student data is entered.

## Build fix — 2026-11-25
- Rewrote the `AssignmentList` JSX component with explicitly balanced elements.
- Removed a duplicated teacher-feedback block from the assignment metadata area; feedback is displayed once in the assignment content area.

## School community update — 26 November 2026
- Added school-scoped community posts with audience controls for the whole school, staff, students and parents.
- Added school groups for communities, classes, subjects and clubs, including membership.
- Added a shared school events calendar with staff-managed event creation.
- Added direct messaging with school membership checks and restricted student/parent conversations to school administrators and teachers.
- Added editable school profile information (description, location, contact phone and website).
- Added responsive community, group, events, messaging and profile screens to the learner workspace.
- Added additive PostgreSQL schema migrations and indexes for the new community features.
- Verification performed: Node syntax checks for server and database modules; TypeScript JSX parser/transpilation check; ZIP integrity check. Full Vite build and live database/API integration tests remain pending because dependency installation timed out in this environment.

## School discovery and public profiles
- Added a public school directory with name, location and education-level filters.
- Added shareable `/schools/:slug` public profiles with school descriptions, programmes, facilities, admissions details, achievements, contact information, public announcements and upcoming events.
- Expanded school profile management so administrators can publish or hide their school's public listing and maintain the information families need when comparing schools.
- Added public membership applications for students, parents/guardians, teachers and staff. Applicants set a password; accounts are created only after school administrator approval.
- Added a school-scoped membership review queue for administrators. Approval creates the appropriate account role inside that school; rejection does not create an account.
- Added a school code field for sign-in when the same email address is used at more than one school.
- Added database migrations for public profile fields and membership requests; no existing student or learning records are intentionally deleted.


## School operations foundation
- Added tenant-scoped attendance records with daily register and upsert marking.
- Added administrator-only fee records and manual payment ledger updates.
- Added class timetable entries with school/class/teacher validation.
- Added responsive School Operations workspace with Attendance, Fees & payments, and Timetable sections.
- Existing learning, school directory, community and membership features are retained.

## Academic administration update

- Added school-scoped student admission/registration records with unique admission numbers and transactional account creation.
- Added teacher profile records for qualifications, specialisations, staff numbers, contact details and employment dates.
- Added audited student class transfers that update the student's current class in the same database transaction.
- Added examination setup, subject result entry, publishing status and restricted report-card result retrieval.
- Added verified parent/guardian-to-student links for controlled family access to published results.
- Added school document upload and authenticated school-scoped downloads.
- Added an Academic Administration workspace with Admissions, Teachers, Class transfers, Examinations, Guardians and Documents sections.
- All new records are scoped to the authenticated school. Database changes are additive; no existing tables or learning records are intentionally dropped.

Verification in this update: Node syntax checks passed for server files; TypeScript's JSX transpiler reported zero JSX parse diagnostics; ZIP integrity is checked after packaging. Full Vite production build and live PostgreSQL migration/integration tests remain pending because dependency installation timed out in the build environment.

## Final source audit pass — 26 November 2026
- Applied one shared messaging permission rule to both sending and reading conversations. This closes a read-side authorization gap where a signed-in member could request a conversation with a contact type that the send endpoint would reject.
- Restricted student and parent exam-result access to published examinations; draft results remain visible only to school administrators and teachers.
- Prevented a membership request from being marked approved when account creation collides with an existing school account.
- Added strict calendar-date and 24-hour time validation for attendance and timetable inputs so malformed values are rejected as client errors rather than surfacing as database failures.
- Added a startup guard for missing database configuration and weak/missing JWT secrets.
- Changed `/api/health` to verify PostgreSQL connectivity before reporting the service as healthy.
- Added PostgreSQL pool error logging and cleanup of uploaded files when the corresponding database insert fails.
- Restricted the parent navigation to parent-relevant workspace sections rather than showing school-administration controls.
- No dependencies were installed and no package installation was attempted.
- Verification performed after these edits: server JavaScript syntax checks, JSX parser/transpilation check, Render YAML parsing and ZIP integrity check. Production Vite build and live PostgreSQL/tenant-isolation integration tests remain outstanding.

## 27 November 2026 — extended school operations update

- Added verified-parent child overview API for attendance, fee balances, assignments, study activity and published examination results. Access is restricted to verified guardian links; students can only request their own overview.
- Added a school-scoped in-app notification inbox with read and read-all actions, plus a staff endpoint for sending a notice to a user in the same school.
- Added finance foundations: school fee-plan records, finance summaries (billed, collected, outstanding and overdue counts), and an expense register.
- Added a school library catalogue and circulation endpoints for issuing and returning books, with copy counts protected by database transactions.
- Added a school-scoped administrative audit event table and automatic logging of successful authenticated write requests without storing request bodies or credentials.
- Added workspace screens for Parent Portal, Finance, Library Circulation, Notifications and Audit Log.

These additions are source-level features. They do not provide payment-gateway processing, recurring billing automation, email/SMS/push delivery, a platform-owner subscription console, or marketplace checkout/payouts. Those remain separate work and must not be represented as live capabilities.

## Additional workflow completion — 27 November 2026
- Added a school administrator action to apply a fee plan to all students or a selected class, generating individual fee ledger records while skipping matching existing records.
- Completed the library circulation screen with an issue-book workflow, borrower selection and due-date validation; the existing transactional return flow restores available inventory.
- Added in-app notifications for students when an immediately published assignment is created and when a teacher marks their submitted work.
- These are school-scoped in-app workflows. They do not send email, SMS or push notifications and do not process payments.


## School-controlled fee arrangements
- Kept the EduTrack subscription price separate from each school's own student fee policies.
- Added custom instalment schedules (2–24 payments), with school-selected first due date and interval.
- Added transaction-level payment history with payment date, method, receipt/reference and notes, plus balance validation and allocation against instalments.
- Added fee account and payment-history visibility in the school finance workspace; parents/students can see instalment schedules in their portal.
- This remains manual school bookkeeping; no online payment processing or provider verification is claimed.

## Render deployment fix
- Validate `PORT` as a numeric TCP port and fall back to `10000` when an invalid value is configured, preventing Node from binding to a named pipe.
- Bind explicitly to `0.0.0.0` and log the actual TCP address; report bind errors clearly.
- Upgrade Multer from the vulnerable 1.x line to 2.x.

## Role-based registration and tailored onboarding (2026-11-27)
- Replaced the single school-only registration entry with a role-first onboarding flow for school administrators, teachers, students, and parents/guardians.
- Added tailored setup questions: school type, education level, location, approximate population and priorities for school administrators; class/year for students; subject/responsibility for teachers; and child/class/relationship details for parents.
- School administrators create a separate school workspace and become its first administrator.
- Teacher, student and parent registrations submit membership requests to the selected public school. The existing administrator approval workflow remains in place; requests do not create active accounts before approval.
- Parent onboarding explicitly requires administrator verification and a verified guardian link before private child records are available.
- Added additive database columns for school onboarding profile answers; existing school/user records and roles are preserved.


## Separate public landing page and dedicated onboarding routes (2026-11-27)
- Split the public marketing homepage from account creation: `/` is now a dedicated EduTrack landing page with clear Get started and Log in actions.
- Added dedicated `/get-started` and `/sign-in` routes so the landing page no longer embeds registration forms.
- Added a focused role-first signup journey that asks whether the visitor is a school administrator, teacher/staff member, student, or parent/guardian, then presents the matching school setup or membership application questions.
- Moved school discovery to its own `/schools` destination, separate from the homepage and account creation.
- Added responsive layouts for the separate landing, sign-in, and onboarding experiences while retaining the EduTrack blue-and-white identity.

## 2026-11-28 — Public homepage professional refinement
- Reworked the public homepage to remove the repetitive role-selection conversion section and give each section a distinct purpose.
- Added a product-led showcase with a clearly labelled illustrative school dashboard preview; it is not presented as live school data.
- Added benefit-led explanations for school leadership, teachers and families.
- Added role-specific entry links into the existing `/get-started` onboarding flow.
- Added a three-step explanation of school workspace creation, membership requests and school approval.
- Added a dedicated school-directory promotion and a stronger final call to action.
- Refined desktop and mobile typography, spacing, card treatments, navigation and footer.
- Kept the existing API, authentication endpoints, database schema, account onboarding flow and school directory routes unchanged.

## 2026-11-28 — Professional public experience and guided onboarding

- Kept the public marketing homepage separate from `/get-started`, `/sign-in`, and `/schools`.
- Reworked registration into a four-stage guided journey: role selection, role-specific school/context questions, account credentials, and a final review step.
- Added a clear progress indicator, mobile-first wizard layout, review summary, contextual privacy/approval guidance, and back/continue navigation.
- School administrators provide institution profile and priority information before creating their administrator account.
- Teachers, students, and parents select an existing school and provide role-specific membership details before sending a request for school approval.
- Reused the existing `/api/auth/register-school`, `/api/public/schools/:slug/apply`, and `/api/auth/login` endpoints. No database schema, authentication, approval, subscription, or workspace logic was changed.
- Verification: backend JavaScript syntax check passed; source-level route/flow checks passed. Frontend production build and live database registration were not verified in this environment because npm dependency installation timed out.

## Public website visual detailing refinement — 2026-11-28
- Added restrained architectural detailing to the public homepage: fine grid texture, soft radial lighting, precise blue accent rules, framed hero photography, and subtle section markers.
- Refined role cards, process steps, directory callout and product-preview surfaces with consistent borders, shadows, hover feedback and focus-visible states.
- Kept the white-first, independent EduTrack identity and blue/navy palette; no NicheFlow branding, components or styling were introduced.
- Changes are CSS-only and do not alter authentication, registration data, API routes, database schema or school access rules.
- Production build could not be run in this environment because Vite dependencies were not available and package installation timed out. Run `npm install` then `npm run build` before deployment.


## December 1, 2026 — Library upload and navigation correction

- Added a dedicated upload action to My Library and strengthened multipart upload validation and success handling.
- Personal library filtering now uses uploader IDs; mobile bottom navigation removed in favour of the existing sidebar.
- See `LIBRARY-UPLOAD-AND-NAVIGATION-FIX.md` for details and verification limits.

## Student learning-record retention fix (2026-12-01)
- Added additive, append-only history tables for homework submission attempts and quiz attempts; existing latest records are backfilled once during database initialization.
- Every homework resubmission and quiz attempt now creates a separate historical snapshot while retaining the existing current-result records used by the current UI.
- Teacher grading updates the latest corresponding homework history snapshot so saved feedback and scores remain with the attempt.
- Student assignment and quiz views now expose a concise recent attempt history.
- Increased the study-session history response window from 50 to 500 records.
- No existing tables or stored records are dropped; no global design or navigation changes were made.

## Learning accountability and student profile
- Added school-configurable achievement grade bands based on published examination results.
- Added daily study task assignment to individuals or whole classes, with due dates and estimated study time.
- Added server-timestamped student focus sessions, task completion reflections, teacher approval/revision workflow and notifications.
- Added dedicated Student Progress / My Progress profile with daily and seven-day activity, task completion and achievement level.
- Added direct student-profile access from the Students directory and included daily learning records in verified parent portal data.
- Reduced repeated internal-page introductory headings while preserving the public homepage and existing application structure.

## Teacher Academic Management Workspace (2026-12-02)
- Added a connected Teacher Academic Workspace for student directory, study monitoring, school verification policy, learning activity creation, grading boundaries and academic rankings.
- Added school-admin-controlled shared policy for allowed/default verification methods, teacher customization and class/school ranking visibility.
- Added student Learning Plan with explanation and supported-file evidence submission, plus direct navigation into Study Room with activity details prefilled.
- Added teacher evidence review, download, approval and revision feedback.
- Scoped teacher student, class, timetable, assignment, quiz, submission, report, study-history, task-review and student-profile access to assigned classes.
- Added additive PostgreSQL migration for school academic policy and daily-task verification/evidence metadata.
- Academic ranking uses marked assignment results, quiz results and published examination results; study time is reported separately.
- Verification methods are evidence workflows, not an anti-cheating guarantee. See `TEACHER-ACADEMIC-WORKSPACE-UPDATE.md` for limitations and access rules.

## Study Experience continuation — December 2026
- Preserve and continue the original StudyPlanner and StudyExperience implementation rather than introducing a duplicate Study Room.
- Restore active/paused resource journeys when students reopen a resource, including the saved method, page and active-time context.
- Add Pomodoro break scheduling by either page groups or a time interval.
- Persist 2X/normal page recall responses separately from notebook notes and expose class-scoped teacher review access.
- Keep YouTube Data API and AI tutor credentials server-side; direct YouTube search remains available when no YouTube API key is configured.
- Add resource-journey and page-recall evidence review to the existing Teacher Academic Workspace monitoring tab, scoped to each teacher's assigned classes.


## Study method branding
- Renamed the Normal Study presentation label to Flow Method.
- Kept 2X Method unchanged.
- Renamed the Pomodoro presentation label to Recharge Method.
- Updated student setup, session status/resume text and teacher monitoring labels.
- Preserved the existing internal method identifiers (`normal`, `2x`, `pomodoro`) to avoid database migrations and maintain compatibility with existing sessions.

## Discover hub and school identity refinement — 3 December 2026
- Reworked Discover into a category-first hub for all content, classmates, posts, public schools, teachers, groups and learning resources.
- Added a school-scoped discovery API with existing visibility and public-school constraints.
- Added text-only post publishing guidance and student safety warnings; video and file attachments are not accepted for community posts.
- Reorganized public school profile details into dedicated tabs and strengthened official school logo/identity presentation.
- Added responsive mobile layouts for category selection, results, post composer and school profile tabs.


## EduTrack Live — Jitsi Meet integration (2026-12-03)

- Added school-scoped live meeting records and additive PostgreSQL migration.
- Added permission-checked create, list, join-token and cancel endpoints.
- Added responsive Live Sessions workspace, group-chat meeting shortcut and embedded Jitsi meeting view.
- Added muted-by-default meeting entry, host moderator claims, in-app session notifications and production configuration guard.
- Added deployment and security requirements in `EDUTRACK-LIVE-JITSI-INTEGRATION.md`.

## Notifications, student status board and ranking refinement — 3 December 2026
- Replaced the flat notification list with category-first filters for school updates, study groups and friends/direct messages, including counts and unread actions.
- Added notification delivery when a study-group member posts and when a permitted direct message is sent.
- Redesigned student progress as a professional status board with overall grade and per-subject levels derived from the school's configured grade bands.
- Subject levels recalculate from marked assignments, completed quizzes and published examinations, so they can rise or fall when results change. Study time remains separate from academic grade.
- Changed overall ranking average to give each assessed subject equal weight, reducing distortion from subjects with more individual marks.
- Added a dedicated school ranking view with grade outlook, subject coverage and CSV export.
- Refined modal overlays, mobile layout and Study Room visual hierarchy.
- Verification: server syntax and JSX parser checks pass. Full Vite build and live database/API checks remain pending.

## PDF reading experience refinement
- Made reflowable, screen-width PDF reading the default in Study Room.
- Fixed PDF text extraction so changing pages while in comfortable reading mode refreshes the text correctly.
- Added best-effort extraction and per-page display of embedded PDF illustrations.
- Unified reading typography and responsive spacing across Android-sized screens and desktop.
- Added an original-layout fallback for scanned/image-only PDF pages.
- See `PDF-READING-EXPERIENCE-UPDATE.md` for implementation details and limitations.

## PDF text reconstruction quality refinement
- Replaced naive PDF text joining with coordinate-aware line and paragraph reconstruction.
- Added repeated-gutter detection for common two-column reading order.
- Improved heading/list structure and used reconstructed text for search and AI study context.
- Added low-quality text-layer detection and original-page fallback rather than presenting suspect extraction as accurate.
- Refined consistent reading typography across mobile and desktop.
- OCR for scanned/image-only PDFs is not included; see `PDF-TEXT-RECONSTRUCTION-QUALITY-UPDATE.md`.

## UI layout audit and alignment fix — December 2026
- Removed a globally leaking Learning Progress stylesheet rule that was hiding page headings across unrelated sections.
- Scoped overlapping Learning Progress task/status/empty-state selectors to the Learning Progress workspace so Learning Plan keeps its own component styling.
- Added cross-page alignment and responsive constraints for headings, action buttons, panels, forms, nested media and mobile navigation.
- Verified CSS parsing, JSX transpilation and server JavaScript syntax. Full Vite build and browser/device visual checks remain to be run because dependencies are not installed in this working copy.

## Professional and simplified UX refinement — 4 December 2026
- Reduced the initial Discover category choices to four clear starting points, with remaining categories behind a More categories control.
- Grouped optional school profile information into an expandable section so essential contact details are easier to find.
- Made fee-plan and expense entry forms collapsible and clarified the finance records hierarchy.
- Applied a consistent, restrained visual refinement to panels, forms, buttons, typography and mobile layouts.
- Preserved existing application routes, permissions, data fields and API behaviour.
- JSX transpilation, server syntax and CSS brace checks passed; production build and real-device browser checks remain outstanding.

## Study Room mobile and PDF corrections
- Fixed the mobile Study Room layout so the session footer no longer overlays the AI Study Partner and page questions.
- Reworked the narrow-screen document toolbar and header controls for readable labels and practical touch targets.
- Improved PDF extraction quality checks and dotted table-of-contents reconstruction; questionable text falls back to the original PDF.
- Reduced the height of empty weekly planner days.

## Teacher Planning & Support — Round 2
- Added class-scoped lesson planning and status tracking.
- Added a reusable school question bank with multiple question types.
- Added staff-only student intervention cases and progress tracking.
- Added school-scoped APIs and assigned-class authorization for teachers.
- Added the Teacher Planning & Support navigation workspace for teachers and administrators.

## Round 3 — School Information Centre

- Added a view-only School Information Centre for teacher and administrator accounts.
- Added read-only timetable, class/student directory, academic reports, noticeboard, document/resource and calendar sections with search controls.
- Reused existing authenticated school data and existing server-side teacher class scoping; no new API endpoints or database migrations.
- Added six static audit assertions; source audit now passes 127 checks.

## Discover compact category rail — Round 7
- Converted Discover category chips to a single horizontal, swipeable row.
- Hid empty result groups from the Everything overview to reduce unnecessary vertical sections.
- Added one concise global empty state when no categories contain results.

## Round 9 — Community and Learning Materials UX
- Made School Community composer copy role-aware so students are encouraged to ask learning questions/share study ideas and staff retain announcement wording.
- Removed duplicate School Learning Materials upload control; staff have one upload entry point, while personal uploads remain in My Library.
- Kept student and parent School Learning Materials views browse-only and corrected their empty state.
- Preserved existing community/material APIs and stored records.

## Round 10 — Community post configuration
- Added post categories: announcements, discussions, questions, learning resources and event updates.
- Added audience controls for school-wide and permitted role audiences, retaining server-side role restrictions.
- Added optional future publication scheduling for teachers and administrators; scheduled posts stay hidden from other members until their publication time and remain visible to their author.
- Added staff pin/unpin controls and pinned-first feed ordering.
- Added additive database columns and an index; existing post IDs and content are preserved.
- File/video attachments, comments/replies and draft management remain out of scope because the current post API/data model does not support them.
- Verification: server JavaScript syntax checks passed. Client production build could not run because project dependencies (Vite) are not installed in this environment.

## Round 15 — School Management Workspace
- Added an administrator-only School Management centre that groups existing management modules by responsibility.
- Added live school summary metrics and responsive management cards that navigate to existing dedicated workspaces.
- Preserved existing role permissions, APIs, and internal dashboards.
- Documented the boundary between existing functionality and future modules such as payroll, procurement, transport, and maintenance.

## Round 17 — Acedia Live meeting design
- Refined the Jitsi video-call overlay with a responsive meeting header, clearer connection status, focused video stage, loading/error states, safety reminder, and mobile-safe footer.
- Preserved existing Jitsi integration, meeting settings, room access, and call controls.


## Round 24 — TelcoMW Wallet and Visa Subscription Payments
- Added a school subscription checkout for TelcoMW Mobile Money (Airtel Money / TNM Mpamba) and Visa card channel.
- Added payment-intent persistence, provider status verification, idempotent receipt creation and 30-day subscription activation only after confirmed `PD` status.
- Added public IPN receiver that re-checks payment status with TelcoMW instead of trusting callback parameters.
- Added pending-payment status checks in the school Subscription page.
- Added Render environment-variable placeholders and provider setup/test notes.


## Round 25 — Account security
- Added self-service password changes requiring the current password and a minimum 10-character new password.
- Prevented reuse of the current and five recently used password hashes.
- Added session-version validation so a password change invalidates other active sessions while retaining the current browser session with a refreshed token.
- Added a responsive password management section to account Settings.
- All database changes are additive; no existing account or school data is removed.


## Round 28 — Finance currency and date safeguards
- Added explicit three-letter currency validation to the school fee ledger and expense register.
- Added calendar-date validation to directly recorded school fee due dates.
- Added currency-code fields to fee-plan and expense forms so international schools are not forced to record every amount as MWK.
- Updated amount inputs to accept decimal currency amounts.
- Existing records and database structure are unchanged; no migration is required.

## Round 29 — Role workflow QA foundation
- Added a dependency-free role-workflow source audit covering student, teacher, parent and school administrator authorization boundaries.
- Integrated role-workflow checks into the standard `npm run audit` command.
- Documented the remaining live-account and database test requirements.

## Round 31
- Fixed assignment resubmission so stale grades and feedback are cleared while prior attempt history remains intact.
- Clarified resubmission behaviour in the student interface and added automated source-audit coverage.

## Round 32
- Validate student quiz answers as in-range integer option indexes before scoring; preserve hidden answer keys for student responses.

## Round 33 — Exam result integrity
- Strict exam result input validation.
- Draft-only result editing; published/completed results are protected.
- Transactional result writes with an examination row lock to prevent publish/edit races.
- Added role-workflow regression checks.


## Round 34 — Report-card access and examination scheduling
- Hardened report-card requests by rejecting invalid, non-positive and unsafe student IDs before database access.
- Added explicit regression checks for published-only report-card results, exact verified guardian links and teacher assigned-class boundaries.
- Exam creation now validates actual calendar dates (not just lexical ordering) and limits titles to 180 characters before inserting records.
- No database migration or production-data changes.

## Round 35 — Parent portal relationship hardening
- Restrict parent child listings to same-school accounts whose role is student.
- Validate parent/student overview identifiers and verify guardian links against same-school student accounts before exposing child records.
- Add regression checks for the parent portal protections.


## Round 36 — Attendance register validation and teacher scope
- Attendance writes now accept only positive safe-integer student IDs (or digit-only ID strings), valid calendar dates, supported attendance statuses and text notes.
- Teacher authorization is checked against the verified same-school student record's class, avoiding a second unscoped student lookup.
- Attendance notes are trimmed and capped at 500 characters before storage.
- Added static audit coverage for the attendance write contract and teacher class restriction.

## Round 37 — School administration integrity
- Hardened class roster counts and parent class visibility.
- Validated and bounded class creation fields and prevented case-insensitive duplicate class names per school.
- Hardened school account creation input validation and class ID handling.


## Round 38 — School class creation concurrency
- Serialize per-school class-name duplicate checks inside a transaction to prevent concurrent duplicate class creation.
- Release the database connection on success, duplicate rejection and failure.
- Add regression checks; no schema migration or existing-data changes.

## Round 39 — Student admissions validation
- Validate and bound student identity, email, password and admission-number fields before creating admission records.
- Enforce bcrypt's 72-byte password limit and validate optional class IDs, admission dates and previous-school text.
- Reject unsafe admission record IDs when updating enrolment status.
- Keep student-account creation and admission registration in one rollback-safe transaction; no schema migration.

## Round 40 — Timetable conflict prevention
- Hardened timetable input validation for positive safe class/teacher IDs, bounded text subjects, valid weekday/time ranges, and text-only room labels.
- Timetable creation now uses a school-scoped PostgreSQL advisory transaction lock so simultaneous schedule writes cannot bypass conflict detection.
- Rejects overlapping lessons for the same class and overlapping assignments for the same teacher, while allowing adjacent lessons.
- Revalidates class and teacher membership within the transaction and releases the database client on every path.
- Added static source and role-workflow regression checks. Live PostgreSQL concurrency testing remains outstanding.

## Round 41 — Teacher profile integrity
- Validate safe teacher IDs and text-only bounded profile fields before persistence.
- Validate optional employment dates as real calendar dates.
- Restrict profile edits to teacher accounts in the administrator's own school.
- Return a clear conflict response when a school-scoped staff number is already assigned.
- Add static source and role-workflow regression checks; no schema migration.

## Round 42 — Finance ledger integrity
- Hardened school fee creation against unsafe student identifiers, non-text/oversized fields and amounts with more than two decimal places.
- Validated fee-payment IDs, amounts, method, date, reference and notes before transaction processing; retained row locking for concurrent payment safety.
- Hardened expense creation with bounded text-only fields and two-decimal amount validation.
- Added source and role-workflow regression checks; no schema migration or payment-provider configuration.

## Round 43 — Finance workflow integration validation
- Reject malformed/non-positive fee identifiers on instalment scheduling and payment-history retrieval; retain school scoping and transaction behaviour.
- Add regression checks for both finance endpoints.

## Round 44 — Finance relationship integrity
- Scope fee ledger student/class joins and nested instalment/payment history to the fee record's school.


## Round 45 — Attendance and legacy finance read-path consistency
- Attendance register class labels now join only classes belonging to the student's school.
- The legacy school fee ledger now requires the linked account to be a same-school student and joins class labels within that school, matching the stricter finance workspace.
- Added regression checks for both read paths; no schema migration or production-data changes.

## Round 46 — Exam-result read integrity
- Validate examination result read identifiers before database access.
- Require parent result visibility to resolve to a verified same-school student account.
- Add source and role-workflow regression assertions.

## Round 47 — School ownership integrity
- Hardened cross-feature joins so class labels and related student/teacher records are scoped to their owning school across timetables, reports, study journeys, tasks, assignments, quizzes, materials, admissions, lesson plans, interventions, parent summaries and fee structures.
- Added role-workflow regression assertions for school-scoped joins.

## Round 48 — Guardian relationship integrity
- Parent dashboard counts, class/material access, discovery, meeting access and guardian administration now validate verified links against same-school student accounts.
- Guardian administration also verifies the linked parent account remains a same-school parent.
- Added source and role-workflow regression checks.


## Round 49 — Health-check reliability
- Render health endpoint now returns HTTP 503 when the PostgreSQL probe fails, rather than leaving an async rejection unhandled.
- Added regression assertions for the unhealthy response.

## 2026-12-07 — Public homepage colour restoration
- Restored the established blue-and-white homepage identity after the Round 22 green/warm palette changed the public landing page appearance.
- Fixed visibility of the secondary hero action label and icon.
- Scoped the correction to the public homepage; authenticated workspace styling and application behaviour are unchanged.
- Static source audit: 198 checks passed; role-workflow audit: 67 checks passed.

## Document-led Course Studio — 2026-12-08
- Added a guided three-stage Course Studio to Teacher Planning & Support.
- Teachers can select a school learning document, set course/class details and an outcome, inspect extracted source sections, include/exclude/rename/reorder lessons, and save the selected sequence through the existing class-scoped lesson-plan API.
- Added responsive blue/white authoring UI and document parsing for text PDFs, DOCX, TXT and Markdown.
- Course records are represented by ordered lesson-plan entries using the current backend schema; a separate first-class course/enrolment model is not yet part of this update.
- JSX syntax checks passed; regression suite passed 17/17; source and role workflow audits passed. Vite production build could not run because Vite dependencies are not installed in the working copy.

## 2026-12-09 — Unified publishing and group post feeds
- Added explicit School Community, Discover and group post destinations.
- Separated the Discover feed from School Community so a post appears only in its selected destination.
- Added a dedicated Posts area to each group workspace alongside Chat and Meetings; group posts are membership-gated.
- Added clear author, destination, audience and timestamp metadata to post cards.
- Restricted edit/delete to the original author and added audited administrator moderation removal.
- Added additive database migration and destination index; existing posts are preserved and default to School Community.
- Advanced service-worker cache to v6.

## 2026-12-09 — School Community redesign and landing-page polish
- Rebuilt School Community around the authenticated school's identity with Home, Discussions, Announcements, Events, Members and Resources views.
- Removed the confusing destination selector from the School Community composer; posts created there remain in the school feed.
- Added school-feed Like and Comment interactions and post reaction/comment counts using existing APIs.
- Restricted official announcement publishing to administrators and teachers at the server boundary.
- Added upcoming school events to the Community Events view, plus community guidelines and links to Groups, Messages and School Events.
- Improved Community mobile navigation, post actions and text wrapping.
- Removed decorative blue landing-page divider/hero underline and improved contrast in the Overview welcome banner.
- Advanced service-worker cache to v7.
- Server syntax check and client JSX syntax transpilation passed. Static source audit: 215 checks passed; role-workflow audit: 67 checks passed; regression suite: 23/23 passed. Vite build could not run because dependencies are not installed in the working copy.

## 2026-12-09 — Course learning experience separation
- Reworked the student Courses landing area to focus on what a course does: ordered curriculum, clear learning objectives and source-based lessons, rather than a generic introductory banner.
- Teacher-published courses now open in a dedicated full-screen Course Player with a curriculum outline and distinct lesson pages instead of expanding inline in the Courses catalogue.
- Document-derived topic courses also open in a full-screen learning surface with a clear course-player header and return navigation.
- Course-player state is reflected in the URL query and restored on refresh; browser Back returns to the course catalogue.
- Updated the Overview Courses shortcut copy to explain the actual structured-learning feature.
- Existing Study Room, teacher Course Studio, course APIs and source documents remain in place. No database migration or record deletion was introduced.
- Client JSX syntax transpilation passed; source and role audits and regression suite run after this update. Persistent lesson-completion/progress tracking and in-lesson assessments remain future work; this update does not claim those are implemented.

## Course sidebar crash fix — 2026-12-09
- Fixed a missing `CheckCircle2` icon import in `client/src/Courses.jsx`. The missing symbol caused the Courses component to throw during render, which surfaced as the generic “Acedia could not load page” error.
- Kept existing course routes, API calls, authentication, and database records unchanged.

## 2026-12-09 — Courses learning-experience separation
- Reworked the student Courses catalogue to prioritise teacher-published classroom curricula and clearly distinguish them from guided readings of school documents.
- Replaced the long all-lessons display with a sequential Course Player: lesson curriculum navigation, one lesson at a time, learning objectives, completion tracking, reflection notes and teacher assessment guidance.
- Added guided source-reading pages for uploaded documents with section navigation, source attribution, personal reflections and local reading progress. These are explicitly not presented as teacher-authored courses.
- Improved document section extraction to ignore common dotted table-of-contents rows and page numbers, recognise Chichewa `Mutu` headings, and explain when only a contents page can be identified instead of presenting it as lesson content.
- Updated the teacher Course Studio document parser to recognise `Mutu` headings and skip table-of-contents rows when proposing lesson sections.
- Progress and reflections are stored locally on the learner's device; no new database tables or APIs were added and cross-device progress sync is not included.

## 2026-12-09 — Dashboard hero contrast correction
- Added a final-cascade dashboard welcome-banner contrast stylesheet.
- Explicitly sets banner headings and supporting copy to light foreground colours on the dark-blue surface, including mobile layouts.
- Keeps the existing white banner action treatment and blue-and-white brand palette.
- No subscription, billing, authentication, database, or role-permission logic changed.

## 2026-12-09 — Mobile Study Room and Study Group Publishing Refinement

- Expanded the mobile Study Room document surface to use the available phone width for both PDF canvas pages and comfortable extracted-text reading.
- Improved mobile reading typography and spacing while retaining the existing Read / Tutor / Questions / Notes navigation.
- Reworked the study-group Posts / Chat / Meetings controls into a compact, responsive layout with consistent label sizing.
- Removed the inline group-post composer from the feed. The feed now has a dedicated Create post action that opens a focused publishing page.
- Added group-post type selection, post appearance selection, image attachment preview, image optimisation, and a dedicated Publish post action.
- Reused the existing authenticated group-post API and membership checks; no database schema or role permissions were changed.
- Preserved existing group messages, meetings, post moderation and school relationships.

## 2026-12-10 — Course Studio authoring and versioning
- Added reusable course templates, typed lesson experiences, drag-and-drop ordering, course revision snapshots and teacher version-history controls.
- Added additive database support for lesson types and immutable course version snapshots.
- Extended student course rendering to identify each lesson's teaching format.
