# EduTrack — notifications, student status board and ranking refinement

## Notification centre
- Replaced the flat notification list with category filters: All activity, School, Study groups, and Friends & messages.
- Added category counts, unread count, clear timestamps, per-item mark-read actions and a mark-all-read action.
- Group chat messages now create notifications for the other members of that study group.
- Direct messages now create notifications for the recipient.
- Existing notification categories remain supported and are grouped as school updates unless they are group/direct-message events.

## Student status board
- Reframed the student learning profile as a professional status board with an overall achievement rank and a separate subject-by-subject status area.
- Each subject displays its current average, grade band, level and progress within that grade band.
- Levels are calculated from the school's configured grade bands, ordered by the minimum percentage: the lowest band is Level 1 and each higher band advances one level.
- Because levels are calculated from current marked results, they can move up or down as new assessment results are entered or corrected.
- Subject status combines marked assignments, completed quizzes and published examination results. Study time and task completion remain separate indicators and do not increase academic grades.
- The overall achievement average gives each assessed subject equal weight rather than allowing subjects with more recorded assessments to dominate the average.

## School rankings
- Added a dedicated School rankings tab to the Teacher Academic Workspace.
- The ranking table shows position, student, class, subjects assessed, balanced average, current grade outlook, marked-work count and study activity.
- Added CSV export for the currently filtered ranking view.
- Students without marked results are not ranked. The current grade outlook is the grade band matching the present average, not a guaranteed future prediction.
- Existing school/class visibility policy and teacher assigned-class scope are retained.

## Visual refinement
- Reworked modal overlays with clearer hierarchy, readable spacing, consistent controls and a mobile bottom-sheet layout.
- Refined the Study Room surfaces, method cards, document area, side panels and session controls while retaining the existing Flow, 2X and Recharge study methods.
- Added responsive layouts for notification filters and the student subject status board.

## Verification and limits
- Backend JavaScript syntax check passes.
- TypeScript JSX transpilation/parser checks pass for main.jsx, LearningProgress.jsx and AcademicWorkspace.jsx.
- Full Vite production build, PostgreSQL migration/query execution and live notification delivery were not run in this environment. Run `npm install` and `npm run build`, then test against a staging database before deploying.
- Direct-message notifications follow existing school messaging permissions. EduTrack's existing contact/messaging model is not changed into a new unrestricted friend-request system.
