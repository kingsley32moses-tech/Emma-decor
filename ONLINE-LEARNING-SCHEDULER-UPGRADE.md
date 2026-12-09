# Acedia — Online Learning Scheduler Upgrade

## Scope applied

Extended the existing Acedia Live Sessions workflow into an online learning scheduler. Existing meeting records and Jitsi join flow are reused; this does not create a parallel events or meeting system.

### Teacher and school administrator scheduling
- Schedule a virtual lesson or teacher consultation for the whole school or a selected class.
- Add a subject and session description.
- Choose a date and time.
- Create a one-time session or a weekly series of 2, 3, 4, 6 or 8 sessions.
- View upcoming sessions with class and subject labels, join, or cancel sessions.
- Teacher class choices are limited to classes assigned through their timetable or assignments; school administrators can schedule for any school class.

### Student and parent access
- Students see class sessions for their own class and school-wide sessions.
- Verified guardians see sessions for their linked child's class and school-wide sessions.
- Class-specific notifications are sent only to the selected class's students, assigned teachers, school administrators and verified guardians linked to students in that class.
- Existing study-group meeting membership rules remain in place.

### Data safety
- Added nullable `class_id` and `subject` columns to `live_meetings` using additive migrations.
- Existing meetings remain school-wide and continue to work.
- Weekly session creation is performed in one database transaction; partial series are rolled back on failure.
- No existing records are deleted or rewritten.

## Verification performed

- Source audit: **140 checks passed**.
- Backend JavaScript syntax: passed (`server/src/index.js`, `server/src/db.js`).
- JSX parsing: **10/10 files passed**.
- CSS parsing: **12/12 files passed**.
- PWA manifest JSON: passed.
- ZIP integrity: passed.

## Limitations

- Production Vite build was not run because dependencies are not installed in this environment.
- No PostgreSQL database was available, so migrations, transaction behaviour, class permissions and notification delivery were not exercised against a live database.
- No authenticated browser walkthrough or Jitsi call test was performed.
- Online video meetings still depend on the existing Jitsi production configuration (`JITSI_DOMAIN`, `JITSI_APP_ID`, `JITSI_APP_SECRET`). Scheduling is available in the app, but live joining in production requires that configuration.
- No Render deployment was performed.
