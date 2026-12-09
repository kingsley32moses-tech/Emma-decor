# Acedia — Teacher Planning & Student Support, Round 2

## Implemented

This release extends the existing Teacher and School Admin workspaces with a dedicated **Teacher Planning & Support** page. The existing Gradebook & Exams workspace and all earlier project files are retained.

### 1. Lesson Planner & Scheme of Work
- Create class-specific lesson plans with subject, topic, date and duration.
- Record learning objectives, teaching activities, resources and assessment evidence.
- Track each plan as planned, taught or deferred.
- Teachers can create plans only for classes assigned through the school timetable or assignments; administrators can oversee school plans.

### 2. Question Bank
- Save reusable questions by subject and topic.
- Supports multiple-choice, short-answer, true/false and essay question types.
- Stores answer/marking guidance and marks allocation.
- Questions can be school-wide or associated with an assigned class.
- Multiple-choice questions require at least two options.

### 3. Student Intervention Centre
- Record a factual learning concern and a support action plan for a student.
- Add an optional review date and subject.
- Track open, in-progress, resolved and closed cases.
- Intervention records are restricted to staff APIs; students and parents have no access to these endpoints.
- Teachers can create cases only for students in their assigned classes. Teachers see their own cases while they retain the relevant class assignment; administrators can oversee school cases.

## Data safety and architecture

- Added three new tables with `CREATE TABLE IF NOT EXISTS`: `teacher_lesson_plans`, `teacher_question_bank`, and `student_intervention_cases`.
- No existing tables or records are dropped, reset or rewritten.
- All new records are school-scoped.
- No new parallel examination, attendance, messaging or finance system was introduced.
- No deployment or live database migration was performed.

## Verification performed

- Static source audit: **121 checks passed**.
- Backend JavaScript syntax: passed for `server/src/index.js` and `server/src/db.js`.
- JSX/JavaScript transpile parsing: **9 / 9 client source files passed**.
- CSS parsing: **10 / 10 stylesheets passed**.
- Relative client imports: **18 checked, 0 missing**.
- Source ZIP integrity: checked after packaging.

## Not verified in this environment

- Frontend production build: not run because client dependencies are not installed in this workspace (`vite` is unavailable).
- PostgreSQL migration/startup and API integration: not run because no test database is configured.
- Authenticated teacher/admin workflows, mobile browser QA and real student data: not tested.
- Deployment: not performed.

Before production use, install dependencies in a network-enabled development environment, run the additive migration against a disposable PostgreSQL database, test with seeded admin and teacher accounts from different classes, and complete browser/mobile QA.
