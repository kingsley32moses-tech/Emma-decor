# Acedia — Teacher & School Management Upgrade, Round 1

## Scope applied

This upgrade adds a dedicated **Gradebook & Exams** workspace for teachers and school administrators. It uses the existing school-scoped examination and result APIs rather than introducing a duplicate assessment database.

### Gradebook & Exams
- Create examination periods with title, term, academic year and dates.
- Select an examination and enter a student's subject score, maximum score and teacher feedback.
- Review saved results in a responsive table.
- School administrators can publish or complete examinations.
- Teachers can create examinations and enter results only for students the server recognises as belonging to their assigned classes.
- Published results continue to use the existing student/verified-parent report-card visibility rules.

## Existing capabilities reused instead of duplicated

The current project already contains several of the requested management foundations:
- Attendance register and date-scoped attendance recording in School Operations.
- Timetable management and teacher timetable visibility.
- Admissions, staff/teacher profiles, class transfers, guardian links, examinations and school documents in Academic Administration.
- Academic monitoring, student directory, learning-task verification, grading policy and study-journey review in Academic Workspace.
- Finance, fees and expenses in Finance.
- Existing school Messages and Meetings for parent communication and scheduled conversations.

These existing tools remain in place. This release does not create parallel copies of their records.

## Important limits / next phases

This is the first implementation phase, not the full long-term management suite. A dedicated lesson-plan and scheme-of-work record system, intervention case plans, staff leave/HR workflows, asset inventory, and expanded class-register features still need their own data models, APIs, permission design and UI. They are not represented as completed features in this release.

## Data and deployment safety

- No destructive database migration was added.
- No existing records were intentionally changed or removed.
- No deployment was performed.
- Existing examination and result APIs are reused.

## Verification

The source audit includes checks for Gradebook navigation, component integration and reuse of the examination/result APIs. Static source audit is not a substitute for authenticated PostgreSQL integration tests or browser testing. Production build and role-based runtime tests must be completed in staging before deployment.
