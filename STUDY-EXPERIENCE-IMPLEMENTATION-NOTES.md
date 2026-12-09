# Study Experience — targeted continuation

## Existing functionality preserved
The original EduTrack source already included and continues to use:
- `StudyPlanner.jsx` and its personal weekly timetable backed by `student_study_schedule`.
- `StudyExperience.jsx` as the integrated reader-to-study journey.
- The three study methods: Normal, 2X timed reading and Pomodoro.
- The document outline, page navigation, PDF text extraction/search, AI study partner, page questions, private notes, optional teacher note sharing, bookmarks, reflection, and the YouTube break panel.
- Existing `resource_study_journeys`, `resource_study_progress`, `resource_study_notes`, and `resource_study_bookmarks` data structures and APIs.

## Targeted improvements in this update
- Restores an existing active or paused journey when the same resource is reopened, including its method settings, page, elapsed active time and break preferences.
- The reader's opening action now offers to continue an unfinished journey rather than accidentally creating a fresh one.
- Pomodoro can now trigger breaks either after a configured number of pages or after a configured time interval.
- Adds additive `break_mode` and `break_interval_minutes` columns to `resource_study_journeys`.
- Adds `resource_study_recalls` to preserve page-by-page recall answers separately from personal notebook notes.
- Saves recall answers for both normal study and 2X mode. Normal mode returns to the same page; 2X mode advances after a submitted recall answer.
- Adds an authorized teacher/admin endpoint for reviewing recall answers for a study journey. Teacher access is limited to assigned classes.
- Closing the Study Room pauses any active journey so time spent outside the room is not added to active study time.
- YouTube recommendations continue to use the existing `/api/study/youtube` route. `YOUTUBE_API_KEY` enables in-app results and embedded playback; without it, students receive a direct YouTube search link rather than fabricated recommendations.
- AI tutoring continues to use the existing `/api/study/ask` route and requires `OPENAI_API_KEY`.

## Database migration
The existing `initDb()` adds two columns to `resource_study_journeys` and creates `resource_study_recalls` plus an index. These are additive changes. No existing rows or uploaded source documents are deleted or rewritten.

## Configuration
- `YOUTUBE_API_KEY`: optional, required for curated YouTube Data API results and embedded videos.
- `OPENAI_API_KEY`: optional, required for AI tutoring.
- `OPENAI_MODEL`: optional; defaults to `gpt-4o-mini` in the existing API.

## Verification limits
JavaScript syntax and JSX parsing are checked in this delivery. A production Vite build, live PostgreSQL migration, authenticated student/teacher workflows, YouTube API quota behaviour and embedded video playback still require the deployment environment and configured service keys. Do not treat source-level checks as live end-to-end verification.
- Extends the existing Teacher Academic Workspace monitoring tab with a resource-study journey table and evidence review panel. Teachers/admins can inspect page recall answers and only those notebook notes a student explicitly shared; teacher access is enforced server-side by the assigned-class policy.
- In 2X mode, page navigation is locked until the reading timer expires and all three page-specific recall prompts are answered. Answers are stored separately as recall evidence. Normal Study allows optional one-question recall without forcing a page advance.


## Study method names
- `normal` is displayed to students and teachers as **Flow Method**.
- `2x` remains **2X Method**.
- `pomodoro` is displayed to students and teachers as **Recharge Method**.
- These are presentation labels only. Existing API values, database constraints and historical study records remain unchanged.
