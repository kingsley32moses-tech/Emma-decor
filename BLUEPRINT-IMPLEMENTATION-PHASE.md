# EduTrack Blueprint Implementation — Coordinated Phase

## Target
Use the supplied EduTrack Website Blueprint Board as the visual and functional reference while extending the existing React/Vite application. Preserve the current Express API, PostgreSQL schema and records, JWT authentication, school isolation, routes, and existing feature modules. This is not a rebuild and does not create replacement pages or mock school data.

## Existing feature coverage found in the supplied source
The application already contains routes/views for the public homepage and school directory; login and guided registration; Overview; Study Room; My Library; Learning Materials; Assignments; Quizzes; Submissions; Reports; Students; Teachers; Classes; Parent Portal; School Operations; Academic Administration; Finance; School Profile; Membership Requests; School Community; Groups; Events; Messages; Notifications; Library Circulation; Audit Log; Subscription; Settings; and separate platform administration.

## Changes in this phase
- Added show/hide password control to the registration password field, reusing the accessible control already present on sign-in.
- Refined account-form focus visibility and small-screen spacing to align with the blue-and-white design system.
- Preserved password bytes exactly as entered; only email and school code are normalized. Passwords are never lowercased or trimmed.
- Retained role-aware bottom navigation and the existing full sidebar.

## Blueprint pages to validate and refine against real data
1. Public homepage and school directory.
2. Login and guided registration.
3. Student Overview, Study Room, Assignments, Quizzes, Results/Reports.
4. Teacher Overview, Classes, Assignments, Submissions, Reports.
5. Parent Portal, Messages, Notifications.
6. School administration, operations, finance, library, subscriptions and audit log.
7. Platform-owner administration, isolated from school workspaces.

## Verification status
- Server source syntax: run separately with `node --check server/src/index.js`.
- Service worker source syntax: run separately with `node --check client/public/service-worker.js`.
- Archive integrity: run after packaging.
- Production Vite build: requires dependencies to be installed; not claimed as passed unless `npm run build` completes.
- Live database connectivity, real account sign-in, school-to-school isolation, role permissions, file upload persistence and actual phone/desktop browser inspection require a deployed staging environment and real authorized test accounts. No live credentials or private records are included in this package.

## Human-design acceptance gate for every updated page
- Page purpose and information hierarchy are immediately clear.
- Blue/navy/white palette is consistent; no stray green accents.
- Typography, spacing, buttons and icons are deliberate and consistent.
- Content reflects real school workflows; no invented statistics or fake records.
- Empty, loading, success and error states are useful and understandable.
- Keyboard focus, labels, contrast and touch targets are usable.
- Layout is inspected at phone and desktop widths.
- Primary interactions are tested against the actual API and role permissions.
