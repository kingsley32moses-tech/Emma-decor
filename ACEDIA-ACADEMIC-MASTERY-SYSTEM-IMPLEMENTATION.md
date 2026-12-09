# Acedia Academic Mastery System — implementation notes

This update adds a first implementation layer for evidence-based academic mastery. It is additive and does not delete or rewrite student, assessment, school, authentication, or course records.

## Implemented

- Added a recommended eight-band school grading template: A++, A+, A, B, C, D, E and F. Schools still control the official percentage boundaries and descriptions through the existing school grade-scale settings.
- Added a central server-side mastery calculation module (`server/src/academic-mastery.js`).
- Subject discovery includes subjects found in recorded study sessions, completed focus sessions, resources with reading progress, and published courses assigned to the student's class. These sources create subject exposure only; they never create a grade.
- Current subject grades use scored evidence from teacher-marked assignments, completed quizzes and published examinations.
- Current mastery requires at least three assessment records within a rolling 60-day freshness window. The current score is calculated from up to the five most recent assessment records.
- Subjects with no assessment evidence, insufficient recent evidence, or stale evidence do not receive a current grade. The UI shows an evidence status instead.
- A decline flag is raised when the latest two results average at least 10 percentage points below the preceding three results. A declining subject is not counted as currently verified and does not contribute to the overall rank.
- Overall rank is calculated from currently verified subjects only, with equal subject weighting. If some subjects are unverified, the overall status is explicitly provisional. If no subjects are verified, no overall grade is displayed.
- Added an append-only `student_subject_mastery_history` table. The profile endpoint records a snapshot only when the grade/status/evidence signature changes and displays recent history.
- Study time, reading activity, task completion and course enrolment do not directly increase mastery grades.
- Advanced the service-worker cache version to ensure updated client assets are fetched after deployment.

## Important policy choices in this first pass

- The 60-day freshness window, minimum of three recent assessments, five-result rolling window, and 10-point decline signal are initial system defaults, not universal educational truths. They should be configurable at school level after pilot validation.
- Assessment records from different types currently have equal weight within the five most recent results. The overall rank uses equal subject weighting. There is not yet a school-configurable assessment weighting engine.
- This update uses the existing teacher-created quizzes, marked assignments and published exams. It does not automatically generate new questions from a student's reading material. That requires a separate source-grounded question-generation and review workflow; Acedia must not invent assessment questions or treat reading as proof of understanding.
- Subject discovery is based on the currently available tracked activity and published course metadata. It does not yet infer a subject from arbitrary unclassified document text.

## Verification status

- `node --check server/src/index.js`: passed.
- `node --check server/src/db.js`: passed.
- `node --check server/src/academic-mastery.js`: passed.
- Existing source audit: 215 checks passed.
- Existing role-workflow audit: 67 checks passed.
- Existing regression suite: 31 tests passed.
- Production frontend build not run because dependencies are not installed in this workspace.
- Preflight could not pass because this local package copy has no `DATABASE_URL` or configured `JWT_SECRET`.
- No live PostgreSQL migration, real-account role test, browser/mobile test, GitHub push or Render deployment was performed.

## Source provenance

This implementation is based on the Acedia archive `Acedia-Mobile-Study-and-Groups-Refinement-2026-12-09.zip`. It has not been compared against the latest GitHub `main` branch or the live Render deployment. Review/merge into the latest source is required before deployment.
