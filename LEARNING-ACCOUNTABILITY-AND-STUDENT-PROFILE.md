# Learning accountability and student profile update

This update adds a school-scoped learning accountability workflow without replacing the existing React/Vite application, Express API, authentication, PostgreSQL database, or school membership model.

## Internal page hierarchy

- Removed the repeated large internal page title/intro block; the existing workspace breadcrumb is now the single current-page label.
- Kept contextual action buttons (such as Add student, Create assignment and Upload material) visible at the top of the relevant pages.
- Removed the duplicate page heading on Overview because the dashboard already has its own welcome/dashboard content.
- Left public homepage content and individual task/action sections intact.

## Daily learning workflow

- School administrators and teachers can assign a daily learning task to one student or a whole class.
- Tasks include subject, instructions, study date, due date/time, and estimated minutes.
- Students see assigned, upcoming, overdue, and revision-needed tasks in their learning profile.
- Students can start a server-timestamped focus session against a task or an independent topic.
- A focus session is saved only after at least one minute and is capped at four hours.
- Students submit a short completion reflection. Teachers/administrators can approve it or request revision.
- Student and staff notifications are generated for new tasks, submissions and reviews.
- Verified parent portal views now include daily tasks and tracked focus sessions.

## Student profile and achievement level

- Staff can open a student's profile directly from the Students directory or select a student in Student Progress.
- Students have a My Progress view.
- The profile displays the student's school/class identity, daily task completion, assignment record, tracked study time, a seven-day activity view, today's tracked sessions and recent learning tasks.
- Academic level is calculated from the average of published/completed school examination subject results.
- School administrators configure the school's own grade boundaries. No grade is assigned until the school saves its grading scale.
- The example grade bands shown in the configuration form are illustrative only and must be adjusted to the school's official grading policy before saving.
- The level is not a class-position ranking and is not based on self-reported study time.

## Data preservation and scope

- New records are stored in additive PostgreSQL tables: `school_grade_bands`, `daily_learning_tasks`, and `learning_focus_sessions`.
- Existing records and tables are not dropped or replaced.
- New endpoints enforce school scoping and role checks; students can only view and update their own tasks and focus sessions.
- Existing manual study-session records remain separate from tracked focus sessions.

## Important limitation

A timer and task submission create an auditable activity record, but software cannot prove that a student was attentive or genuinely understood the material while a timer was running. Understanding is assessed through teacher-reviewed work and published examinations. The system supports independent study and monitoring; it cannot physically guarantee that a student studies.

## Verification status

- Server JavaScript syntax checks passed.
- React JSX transpilation/parsing checks passed using the installed TypeScript compiler.
- Full Vite production build was not run because dependency installation timed out in this environment.
- Database migration and API queries have not been run against the live Supabase database.
- Render deployment and end-to-end student/teacher/parent account tests remain required.
