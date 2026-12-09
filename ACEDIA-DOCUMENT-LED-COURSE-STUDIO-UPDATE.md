# Acedia document-led Course Studio update

## Purpose
Replace the basic teacher lesson-planning entry experience with a structured, document-led course authoring workflow that better matches Acedia's school learning purpose.

## What changed
- Added a dedicated Course Studio tab to Teacher Planning & Support.
- Added a three-stage workflow: course setup, lesson sequence review, and final review.
- Teachers select a school learning document, course title, subject, class, and overall learning outcome.
- PDF, DOCX, TXT and Markdown source files are read through the existing authenticated material-view API.
- Extracted document headings/sections are presented for teacher review; teachers can include/exclude, rename and reorder lessons.
- Lesson content is sourced from the selected document rather than fabricated by an AI generator.
- Course creation saves each selected section through the existing school- and class-scoped lesson-plan API. The course title and source-document reference are retained in each lesson's resource field.
- Existing lesson planner, question bank and student intervention workflows remain available.
- Added responsive blue/white professional styling for desktop and mobile.

## Data and architecture notes
- No database tables, records, accounts, permissions, or existing APIs were replaced.
- No new course-container table or student course-enrolment model was introduced. The current backend's persistent authoring primitive is `teacher_lesson_plans`; therefore a created course is saved as an ordered set of lesson-plan records, not as a separate first-class course entity.
- Multi-record creation is sequential. If a request fails partway through, the interface reports how many lesson records were saved; check the lesson-plan register before retrying to avoid duplicates.
- The teacher's class assignment permissions continue to be enforced by the existing lesson-plan API.

## Verification
- JSX/TSX transpilation syntax check: passed for TeacherPlanning.jsx and main.jsx.
- Regression tests: run after this update; see delivery notes.
- Source and role workflow audits: run after this update; see delivery notes.
- Production Vite build and browser/device testing: not performed because dependencies are not installed in this working copy.

## Course publishing and student delivery correction (2026-12-08)

- Added additive `learning_courses` and `learning_course_lessons` tables. Existing lesson plans and uploaded materials are not deleted or rewritten.
- Teacher Course Studio now creates one course record and an ordered set of source-backed lessons in a single database transaction, instead of creating unrelated lesson-plan rows.
- Added authenticated `GET /api/courses` and staff-only `POST /api/courses` endpoints. Course reads are school-scoped; students see published courses assigned to their own class; teachers see their own/assigned-class courses; school administrators can oversee school courses.
- Student Courses now loads and displays teacher-published courses, lesson order, learning objectives and extracted source content.
- Added regression coverage for teacher publishing and student course consumption.
- The course text remains extracted source material; no AI-generated additions are represented as document facts.
