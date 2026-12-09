# Acedia Course Studio implementation — 2026-12-10

## Scope
Extended the existing Teacher Course Studio rather than replacing the existing authoring workflow or changing Study Room.

## Implemented
- Four reusable course starting templates: Concept, Practical Learning, Revision Pathway and Project-Based Course. Templates seed editable learning outcomes and assessment guidance; they do not generate factual lesson content.
- Lesson experience types: Reading, Worked Example, Activity, Discussion and Assessment. The selected type is stored with each lesson and shown in the student course player.
- Drag-and-drop lesson reordering in the authoring sequence, while retaining accessible move-up/move-down controls.
- Existing review stage remains the course preview before publishing.
- Additive `lesson_type` migration on `learning_course_lessons`.
- Append-only `learning_course_versions` table stores version snapshots and change notes. Initial publication creates version 1; course revisions append a new snapshot without deleting previous versions or rewriting old lesson rows.
- Staff-only version history endpoint and course revision endpoint. Revisions are restricted to the original course author or a school administrator; class access and approved source-material checks remain enforced.
- Teacher Course Studio now lists managed courses, exposes version history and lets the author prepare a revision from the latest saved snapshot.
- Student course delivery reads the latest saved version snapshot while retaining compatibility with older courses that predate version history.

## Data safety
- All database changes are additive.
- Existing course rows, lesson rows, source documents, accounts, authentication and role permissions are preserved.
- Version snapshots are append-only. A revision updates the current course metadata and adds a snapshot; previous snapshots remain available.
- Course text continues to be based on selected school materials or teacher-entered content. Templates only provide structure and suggested outcomes/assessment approaches.

## Verification
- `node --check server/src/index.js`: passed.
- `node --check server/src/db.js`: passed.
- TypeScript JSX transpilation syntax check for `TeacherPlanning.jsx` and `Courses.jsx`: passed.
- Source audit: 215 static checks passed.
- Role-workflow audit: 67 static checks passed.
- Regression tests: 38/38 passed, including new Course Studio template, lesson type, drag ordering and version-history checks.
- Production Vite build not run because workspace dependencies are not installed.
- Preflight was attempted and correctly blocked because `DATABASE_URL` and a sufficiently long `JWT_SECRET` are not configured in this isolated workspace.
- Live PostgreSQL, role-account, browser and device testing have not been performed.

## Deployment note
This package is based on the available Acedia source archive used for the preceding Academic Mastery update, not a verified checkout of the latest GitHub `main` branch. Reconcile with the current repository before deployment. No GitHub push or Render deployment was performed.
