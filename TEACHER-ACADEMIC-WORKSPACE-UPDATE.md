# Teacher Academic Management Workspace update

## Scope applied

This update adds a connected teacher/school academic workspace while preserving the existing React/Vite client, Express API, PostgreSQL schema, authentication and school relationships.

### Teacher Academic Workspace
- New role-visible workspace for school administrators and teachers.
- Student directory displayed as a searchable, filterable, sortable rows-and-columns table.
- Academic averages combine marked assignment submissions, latest quiz results and published examination results.
- Class rankings are available to teachers for their assigned classes; school-wide ranking is visible to administrators when enabled by school policy.
- Study session counts are displayed separately and do not increase academic rank.
- Individual student profiles open through the existing Learning Progress view.

### Shared authority
- School administrators define the allowed study-verification methods, default methods, whether teachers can customize methods per activity, and whether class/school rankings are enabled.
- Teachers can choose from the methods approved by their school when assigning a daily learning activity, subject to the school's customization setting.
- School grading boundaries remain administrator-controlled through the existing grade-scale endpoint.
- Teacher access to students, reports, submissions, quizzes, study records, task review and timetable is restricted to classes associated with the teacher through timetable assignments or teaching assignments.

### Verification methods
- Teacher-created quiz or examination (uses the existing quiz/examination features).
- Show working / written evidence.
- Oral explanation (teacher follow-up live or at the next lesson; the teacher records the review).
- Practical demonstration (student may attach a supported photo or document).
- Learning journal.
- Open-book application.

A timer, self-reported study duration or online quiz alone is not treated as proof of independent work. Teacher review is required before submitted daily-task evidence is marked approved. Similar answers are not automatically labelled cheating.

### Student Learning Plan
- Students now have a Learning Plan navigation item.
- Students see their assigned daily learning activities and the verification methods selected by the teacher.
- Students submit an explanation and may attach one supported evidence file (PDF, Word, text or image; upload limit follows the existing 15 MB file limit).
- Submitted work enters the teacher's Study Monitoring queue.
- Students can open the relevant activity in Study Room; the subject and activity title are prefilled for their study log.

### Study Monitoring
- Teachers/admins see submitted daily learning tasks, student/class details, selected methods and student explanations.
- Teachers can download attached evidence and approve a task or request a revision with feedback.
- Teacher review and evidence download enforce class-level access for teachers.
- Written-working and practical-demonstration activities require an attached supported evidence file; oral-explanation activities require the teacher to record the follow-up result before approval.

## Database changes

Additive migration only:
- `school_academic_policies` stores each school's academic verification and ranking policy.
- `daily_learning_tasks` receives verification-method and evidence metadata columns.
- Existing student, school, class, assignment, quiz, exam, library and authentication records are not deleted or replaced by this migration.

The migration runs through the existing `initDb()` startup path. It has not yet been executed against the user's live Supabase database.

## Access rules

- Administrators: whole-school directory, school policy, grading scale and school ranking.
- Teachers: students and records from classes assigned through the school timetable or an existing class teaching assignment; school-wide ranking is not exposed to teachers.
- Students: only their own Learning Plan and evidence.
- Parents: continue using the verified Parent Portal; direct task evidence access is denied.

For teachers to see a class, a school administrator should assign the teacher to that class in the timetable. Existing class-specific teaching assignments also establish class scope.

## Limitations not to misrepresent

- This is not an anti-cheating or remote-proctoring system. It cannot prove that a student did not consult notes or receive help.
- The current evidence uploader supports PDF, Word, text and image files. It does not yet upload audio or video recordings.
- Oral explanation is a teacher-led live/in-person follow-up, not automated speech recording or analysis.
- The quiz/examination option connects to existing EduTrack assessment records; this update does not add automatic randomized question selection, enforced exam timers, webcam monitoring or browser lockdown.
- The student Learning Plan is connected to the existing Study Room by pre-filling the activity's subject and title. The existing Study Room focus timer remains a client-side timer; it is not represented as tamper-proof proof of study.
- Build and live end-to-end tests remain pending because dependency installation timed out and Vite is not present in the working source environment.
