# Acedia Round 47 — School ownership integrity

## Purpose
Strengthen existing academic, learning, timetable, admission and reporting workflows so related student, teacher, class, group, material and fee labels are joined only within the owning school.

## Changes
- Scoped timetable class and teacher joins to the timetable's school.
- Scoped class labels in academic performance reports to the student's school.
- Scoped study-journey student, class and material joins to the journey's school.
- Scoped learning-task student, class and assigning-user joins to the task's school; student role is explicitly required.
- Scoped assignment, quiz, quiz-result, material, live-meeting, admission, lesson-plan, question-bank, intervention, guardian overview and fee-structure related class/account joins to their owning school.
- Added static regression assertions for the most important cross-feature school-ownership joins.

## Verification
Static source and role-workflow audits, JavaScript syntax checks, JSX parser checks and ZIP integrity checks are recorded in the Round 47 delivery summary. These do not replace live PostgreSQL or authenticated browser testing.
