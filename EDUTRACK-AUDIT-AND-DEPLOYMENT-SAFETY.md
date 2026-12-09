# EduTrack audit and deployment safety notes

## Changes in this update

- Kept the existing React/Vite frontend, Express API, PostgreSQL schema and existing feature modules.
- Reworked Discover into a search-first layout with category filters, quick search suggestions, concise result sections and a collapsed post composer.
- Kept Discover posts and School Community posts on the existing `community_posts` table. Added post edit/delete endpoints with school scoping and author/admin authorization.
- Added an additive `updated_at` column to `community_posts`; existing rows and IDs are retained.
- Updated both Discover and School Community views to expose edit/delete only to the author or a school admin and to refresh the shared feed after changes.
- Tightened audience rules: students can publish school-wide posts only; parents can publish school or parent-audience posts only.
- Restricted parent discovery of students to students connected through a verified guardian relationship.
- Restricted parent accounts from staff-only assignment/quiz endpoints and removed those workspace links from parent navigation. Parent refresh now skips those endpoints and the Parent Portal remains the child-record view.
- Limited parent material uploads/sharing to private personal resources.
- Restricted class lists for students and parents to their own class / verified linked children's classes.
- Tightened teacher access to exam results, result entry, report cards and transfer history to classes assigned through the timetable or assignments.
- Restricted school-document listing and download endpoints to school admins and teachers.
- Removed an unnecessary `DROP CONSTRAINT` from startup schema initialization.

## Database and migration safety

The existing startup migration mechanism in `server/src/db.js` runs when the server starts. This update uses `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` and existing `CREATE TABLE/INDEX IF NOT EXISTS` patterns. It does not drop tables, truncate data, delete users, recreate IDs or reset records. The new `community_posts.updated_at` field is additive and defaults to the current timestamp for existing rows.

No database connection was available during this audit, so the migration has **not** been executed against the user's live or staging database. No backup was created or verified by this work. Before deployment, take and verify a PostgreSQL backup using the database provider's backup/export process. Do not use a database reset or destructive migration.

## Uploaded files and deployment storage

The existing `render.yaml` defines a persistent disk named `edutrack-uploads`, mounted at `/var/data/uploads`, and sets `UPLOAD_DIR=/var/data/uploads`. Keep that disk and mount path unchanged when updating the Render service. Do not remove or replace the disk during deployment.

The app stores uploaded materials, thumbnails, avatars, logos and evidence files on the filesystem. If the service is deployed to a host without persistent filesystem storage, those files can disappear when the instance is replaced even though database rows remain. For another host, configure `UPLOAD_DIR` to a persistent volume or migrate files to durable object storage before deployment.

## Environment variables to verify

Required:

- `DATABASE_URL`: PostgreSQL connection string for the existing EduTrack database. Do not point this update at a new/empty database if existing records must remain available.
- `JWT_SECRET`: stable secret of at least 32 characters. Keep the existing production value; changing it invalidates existing login sessions.
- `UPLOAD_DIR`: persistent upload directory. Render configuration currently sets `/var/data/uploads`.
- `CLIENT_ORIGIN`: the actual deployed frontend origin(s), comma-separated if needed for production CORS. Update if the service uses a custom domain.

Optional integrations: `YOUTUBE_API_KEY`, `OPENAI_API_KEY`, `OPENAI_MODEL`, and the `JITSI_*` variables documented in `.env.example`. Platform-owner login also uses `PLATFORM_ADMIN_EMAIL` and `PLATFORM_ADMIN_PASSWORD_HASH`. Never put production secrets in the ZIP or source control.

## Deployment sequence

1. Back up the existing PostgreSQL database and verify that the backup can be read/restored.
2. Confirm the existing Render PostgreSQL database is still attached to the service.
3. Confirm the existing `edutrack-uploads` persistent disk is still attached at `/var/data/uploads`.
4. Verify the existing production `JWT_SECRET`, `DATABASE_URL`, `UPLOAD_DIR` and `CLIENT_ORIGIN` values before deploying.
5. Deploy the complete project ZIP to a staging service first if available. Startup runs additive schema initialization; review logs for migration errors.
6. Sign in with existing test accounts for all four school roles and verify the existing files open.
7. Only then deploy to the live service after explicit approval. This project has not been deployed by this update.

## Verification status

- Passed: Node syntax checks for backend JavaScript files.
- Passed: TypeScript parser/transpilation checks for all seven React JSX modules.
- Passed: static source checks for the new post endpoints and role guards.
- Not completed: Vite production build. Dependency installation repeatedly timed out and `vite` is not installed in this environment.
- Not completed: live backend startup, because no production database credentials or database service were supplied.
- Not completed: live API permission tests, Discover/Community database integration tests, browser-based mobile/desktop layout checks, or file persistence verification against the deployed volume.

The existing project does not contain a dedicated individual-user public profile feed. Posts remain attributable to their author and appear in the shared Discover and School Community feeds, but a separate public author-profile post timeline was not added.
