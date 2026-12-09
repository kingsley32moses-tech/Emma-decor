# EduTrack Login, Registration & Mobile Navigation Update

## Scope
This update builds on the existing React 18 / Vite client, Express API, JWT authentication, PostgreSQL schema and role-based school workspace. It is additive and does not reset, drop or replace existing data.

## Changes made

### Login and registration
- Login email is trimmed and normalized to lowercase before submission.
- School profile code is trimmed and normalized to lowercase before submission.
- Server login lookup now compares normalized email and school slug values, avoiding failures caused by accidental spaces or capitalization.
- Password bytes are deliberately not trimmed or lowercased; password case and intentional spaces remain significant.
- Added a show/hide password control with an accessible label.
- Improved the login database-failure response so a database outage is not misreported as a wrong password.
- Kept the existing school-code disambiguation behavior when the same email is attached to multiple school accounts.
- Registration email normalization is applied before sending school creation, independent-account and school-membership requests.
- Existing password hashing, JWT issuance, account roles and approval flow are retained.

### Mobile navigation
- Added a fixed four-item quick-navigation bar for student, parent, teacher and school-admin roles on small screens.
- Kept the full role-filtered sidebar for the complete navigation tree.
- Added a tap-to-dismiss scrim and accessible open/close labels for the mobile drawer.
- Added bottom safe-area spacing for phones with gesture navigation.
- Kept the blue-and-white design system; no new green accent palette was introduced.

## Automated checks performed
- `node --check server/src/index.js`: PASS.
- `node --check server/src/auth.js`: PASS.
- `node --check scripts/preflight.mjs`: PASS.
- Source assertions for normalized login identifiers, preserved password handling, role-specific mobile navigation, and school-scoped identity lookup: PASS.
- ZIP archive integrity: PASS.

## Checks not performed (environment limitation)
- Vite production build: NOT VERIFIED. Dependency installation did not complete in this environment.
- Live Render login and registration: NOT TESTED.
- Live Supabase/PostgreSQL connection: NOT TESTED. No deployment credentials or database access were provided.
- Cross-school isolation using two real school accounts: NOT TESTED against a live database.
- Visual browser inspection at real phone and desktop breakpoints: NOT PERFORMED.

## Human-design review of changed surfaces
- Sign-in: clearer email input behavior, password visibility control, existing restrained two-column layout retained.
- Registration: existing role-led guided onboarding and school selection flow retained; email values normalized before requests.
- Workspace mobile shell: quick actions are limited to the most-used role-relevant destinations; full navigation remains in the drawer.
- Visual system: existing EduTrack navy/blue/white system retained. No generic dashboard/page templates were introduced.

## Required staging acceptance tests
1. Sign in with an existing account using the email in uppercase and with surrounding spaces; confirm it resolves to the same account.
2. Sign in with the correct password; confirm the dashboard opens and refresh preserves the session.
3. Enter an incorrect password; confirm a clear authentication error and no token is stored.
4. Test an email shared by two school workspaces; confirm the school profile code selects the correct workspace.
5. Register a new school using an unused email; confirm exactly one school, subscription row and admin account are created.
6. Register an independent student/parent account; confirm it remains isolated from school workspaces until connected through the supported flow.
7. Test a pending school membership request; confirm it cannot sign in as a school member before approval.
8. Test each role against its permitted pages and API actions; confirm forbidden operations return 403 and one school's data is never visible to another school.
9. On a phone, test every bottom-navigation item, drawer open/close, scrim dismissal, scrolling and keyboard overlap.
10. Check login, registration, dashboard and updated navigation at narrow mobile, tablet and desktop widths.

## Deployment note
The server's `/api/health` endpoint executes `SELECT 1`, so it can confirm database connectivity after deployment. The environment preflight validates connection-string format and JWT secret presence only; it does not authenticate to the database. Do not change the Render `PORT` variable or replace the existing database URL as part of this UI/auth refinement.
