# EduTrack — Deep Product Audit, Round 2

## Source and approach

This pass was performed directly against the complete `EduTrack-Study-Room-Mobile-Reading-Update-3-Audited.zip` project supplied in the conversation. The existing React/Vite client, Express API, PostgreSQL schema, uploaded-file handling, and Render configuration were retained. The project was not recreated from scratch.

The review covered role navigation and API authorization, dashboards, Discover, School Community, public school profiles, parent portal, learning materials, assignments and quizzes, learning plans, study timers, Study Room/reading, communications, school events, attendance, finance, subscriptions, Jitsi sessions, uploads, migrations, and deployment configuration.

## Changes made in this pass

### 1. Role-specific access and navigation

- Student and teacher navigation now includes School Events and Messages, which their backend capabilities already supported.
- Student navigation includes group Live Sessions; parent navigation includes group Live Sessions.
- Admin navigation no longer offers the parent-only Parent Portal or student-only My Progress page.
- Discover student results are restricted by role: students see classmates, teachers see students in assigned classes, parents see verified linked children, and admins retain school-wide access.
- Teachers can access class-shared materials for their assigned classes. Parents can access class-shared materials for verified linked children. The same access rules are applied to the main materials endpoint and Discover search.
- School administrators can see and moderate posts across all internal audiences; other roles remain audience-restricted.
- The backend refreshes a user's current role from PostgreSQL on authenticated API requests. Deleted or moved accounts are rejected even if an old token remains valid.

### 2. Dashboard and parent experience

- Dashboard statistics are now scoped to the account role instead of returning school-wide totals to students and parents.
- Student submission counts are personal; teacher counts are limited to assigned classes; parent counts are based on verified linked children.
- Parent overview actions now lead to Parent Portal rather than the restricted Assignments page.
- The parent overview no longer presents an empty school-wide assignment panel as if it were the child's assignment list.
- Parent fee summaries and finance summaries preserve each record's currency instead of summing mixed currencies and labelling the result MWK.
- Switching between children ignores stale responses from an earlier child selection.
- Expired school subscriptions now show non-admin users a clear message to contact their school administrator. Admins retain access to the subscription details page.

### 3. Discover and School Community

- Discover initial search no longer races its empty initial category search.
- Search responses are sequence-guarded so an older, slower query cannot overwrite newer results.
- Discover group actions now join/open the selected search result, including when it is not yet in the cached group list.
- Discover teacher results can open a direct message conversation.
- Public school profile links work for signed-in users as well as signed-out visitors.
- The public school directory responds to browser Back/Forward navigation.
- Discover, School Community, and profile-independent feeds continue to use the existing shared `community_posts` data model; no duplicate post system was introduced.

### 4. Privacy and public profiles

- New school profiles default to private (`is_public=false`). An update that omits the public/private field preserves the current setting.
- Existing `is_public` values are not mass-reset, because the database may contain intentional school choices.
- Internal School Community posts and internal calendar events are no longer returned by unauthenticated public school-profile endpoints. The public directory labels this section as Public updates and explains that internal posts/events remain member-only.
- Private school logos continue to use signed media URLs rather than an unrestricted public path.
- Authenticated API responses now use `Cache-Control: no-store`.

### 5. Learning workflows

- My Progress now summarises task counts and directs students to Learning Plan for instructions, submissions, evidence uploads, and teacher feedback. This avoids duplicating the full task-submission workflow on both pages.
- Learning Plan checks required evidence before upload and checks the 15 MB file limit in the client; the server remains authoritative.
- Failed study-task evidence submissions clean up the uploaded file rather than leaving an orphan. Notification failure no longer turns a successful evidence save into a false submission failure.
- Teacher approval of oral-explanation tasks requires an oral follow-up note in both review interfaces.
- Starting a focus session from a task uses that task's title rather than potentially stale text from a previous input.
- Focus sessions now use additive `active_seconds` and `last_seen_at` fields plus a heartbeat endpoint. The client pauses its visible counter while the tab is hidden; active time is resumed from persisted active seconds rather than total wall-clock time.
- The weekly study planner defaults to the actual current weekday.
- Attendance and other date defaults use the local calendar date. Changing the attendance date triggers a refresh using the selected date.

### 6. Communications and live sessions

- Opening a notification marks it read before navigating.
- Learning notifications route students to Learning Plan and staff to Student Progress.
- Jitsi camera, microphone, and display-capture permissions now allow the configured Jitsi origin instead of globally denying camera/microphone access.
- AI tutor, YouTube study-video, and focus-heartbeat endpoints have short-term per-account usage limits.

### 7. Uploads and database safety

- Avatar and school-logo uploads now remove the newly uploaded file if the database update fails.
- Study-task evidence uploads clean up failed files.
- The `users.class_id` foreign key is added only when legacy data has no orphan class references; otherwise startup logs a notice and preserves the old records for manual review.
- Unique indexes for pending membership requests, teacher staff numbers, and school subscriptions are created only when existing data has no duplicates. If duplicates exist, a non-unique lookup index is added and a notice is logged rather than aborting startup or deleting records.
- Focus-session heartbeat columns are additive. No existing table, account, post, grade, class, or uploaded-file collection was deleted or reset. Failure cleanup removes only a newly uploaded file when its corresponding database write fails.
- Render's persistent uploads disk configuration was retained.

## Confirmed project strengths retained

- Discover and School Community share the existing post table.
- Audience checks exist in the backend; the UI is not the only security boundary.
- File storage is configured to use Render's persistent disk at `/var/data/uploads` when deployed with the supplied Render configuration.
- User IDs and existing database relationships were not rewritten by this pass.
- No live deployment was performed.

## Remaining issues and design debt

These are not claimed as fixed:

1. **No individual author profile/timeline page:** posts have author attribution and appear in the shared feeds, but the project still has no dedicated user profile timeline. Adding one safely requires an explicit profile visibility design for posts by audience.
2. **No self-service password change or password-reset workflow:** the current settings area does not provide a complete account recovery/change-password experience.
3. **Internal page routing is still mostly React state:** browser URLs do not fully represent all signed-in workspace pages, so refreshing or using browser Back on ordinary workspace pages does not behave like a complete routed application.
4. **Study tracking is split across multiple concepts:** manual Study Room logs, focus sessions, and resource-linked reading journeys are separate records. They serve different purposes but make the overall study-history model harder to explain and maintain.
5. **Teacher task review overlaps:** Academic Workspace and Student Progress both contain parts of the task assignment/review workflow. The student-facing duplicate task list was removed, but staff workflow consolidation remains a product-design decision.
6. **CSS cascade debt remains:** `client/src/style.css` contains many repeated selector definitions and `!important` overrides. A full consolidation without browser screenshots and regression testing would be risky, so it was not blindly rewritten.
7. **Large, dense source files remain:** `main.jsx` is a large single workspace file and `server/src/index.js` contains many routes. A modular refactor should be a separate controlled phase.
8. **No package lockfile is present:** dependency versions are not fully reproducible. A lockfile should be generated and committed in an environment where dependencies can be installed successfully.
9. **Existing visibility values need review:** if an earlier deployment already added `schools.is_public` with a `TRUE` default, those existing values are preserved. Review school visibility in the live database before deployment; do not mass-update without confirming each school's intent.
10. **Legacy duplicates may need manual cleanup:** if the migration logs a skipped uniqueness index, inspect the corresponding duplicate records and resolve them through a planned data correction before relying on uniqueness guarantees.

## Verification performed

- Static source audit: **84 checks passed**. This is a source assertion suite, not an integration test.
- Backend JavaScript syntax checks: passed.
- React JSX parse checks for all seven JSX files: passed.
- CSS parser checks for all client stylesheets: passed with no parse errors.
- Relative import resolution: no missing local imports found.
- External client/server imports: all were declared in the relevant package manifests.
- Environment preflight with dummy, non-production values: passed. It validates format only and does not connect to PostgreSQL.
- ZIP integrity check: to be run on the final archive.

## Not verified

- Vite production build: not completed because dependencies are not installed (`vite: not found`). An installation attempt timed out; the project has no lockfile to use for a reproducible install.
- Backend startup against a real PostgreSQL database: not tested. No live database credentials or test database were supplied.
- SQL migrations against a copy of the existing production database: not tested.
- Real student, teacher, parent, admin, and platform-admin login sessions: not tested.
- Actual Discover posting/edit/delete and cross-account feed refresh: not tested with multiple live accounts.
- Browser rendering, mobile/desktop screenshots, keyboard/accessibility checks, and real Jitsi camera/microphone permission prompts: not tested in a browser.
- Render persistent disk contents, database backups, and backup restoration: not verified.

## Environment variables to verify before deployment

- `DATABASE_URL` — keep the existing PostgreSQL connection string.
- `JWT_SECRET` — retain the existing secret; use at least 32 random characters if creating a new deployment.
- `CLIENT_ORIGIN` — set the exact production EduTrack origin for CORS.
- `UPLOAD_DIR` — set `/var/data/uploads` on Render and keep the persistent disk mounted there.
- `PLATFORM_ADMIN_EMAIL` and `PLATFORM_ADMIN_PASSWORD_HASH` — retain the platform-owner login configuration; the password value must be a bcrypt hash.
- `JITSI_DOMAIN`, `JITSI_APP_ID`, `JITSI_APP_SECRET`, and `JITSI_APP_AUDIENCE` — production live sessions require a secured, JWT-enabled Jitsi server.
- `OPENAI_API_KEY` and `OPENAI_MODEL` — optional AI tutoring integration; keep the key server-side.
- `YOUTUBE_API_KEY` — optional YouTube study-video search integration.
- `PORT` — normally supplied by Render; do not hard-code a conflicting value in the production service.

## Deployment caution

Back up PostgreSQL and verify that backup before deploying. Keep the existing `DATABASE_URL`, `JWT_SECRET`, and Render persistent disk. Keep `UPLOAD_DIR=/var/data/uploads` on Render. Review existing `schools.is_public` values and any migration notices before exposing the public school directory. Deploy to staging first if possible. Do not run a database reset.
