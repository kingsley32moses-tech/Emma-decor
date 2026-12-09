# EduTrack — Deep Audit Round 3

## Purpose and source

This is a further code-level audit of the existing EduTrack project, continuing from `EduTrack-Deep-Audit-Round-2.zip`. The existing React/Vite client, Express API, PostgreSQL schema, account model, file storage configuration, and Render deployment structure were retained. This is not a rebuild.

The pass concentrated on feature hand-offs and data integrity: whether an item visible in one part of the application remains accessible in the next, whether role permissions are enforced at the API boundary, whether secondary operations can make a successful primary action look unsuccessful, and whether multi-step records remain consistent after partial failures.

## Changes made in Round 3

### 1. Study Room and class material access

- The Study Room's `accessibleStudyMaterial` check now follows the same school/class visibility rules as the main Materials library.
- Teachers can open class-shared resources for classes assigned through their timetable or teaching assignments. This fixes the mismatch where a teacher could see a resource in the library but could not open it in Study Room.
- Verified parent-child class visibility is handled consistently by the Study Room access helper, matching the main material-access rules.

### 2. Teacher material-sharing permissions

- Uploading a class-scoped material as a teacher now requires the selected class to be assigned to that teacher through the timetable or an existing teaching assignment.
- The server removes the newly uploaded file if this check fails, so a rejected upload does not leave an orphan file behind.

### 3. Parent fee summary currency integrity

- The parent children endpoint no longer reports a misleading combined fee balance when a child has fees in multiple currencies.
- The legacy `fee_balance` value remains numeric when there is only one currency and is `null` when multiple currencies are present.
- A new `fee_balances` field returns a separate balance for each currency.
- The Parent Portal's detailed fee table already displays each fee with its own currency; this makes the summary endpoint consistent with that behaviour.

### 4. Notifications are now secondary side effects

- Added a best-effort notification helper for notifications associated with learning-task creation/review, assignment creation, grading, and meeting scheduling.
- A notification insert failure is logged but no longer turns a successful primary database action into a failed API response.
- Learning-task creation now commits its task records before attempting notification delivery.
- Existing message and study-task submission notification paths were already best-effort and were retained.

### 5. Assessment history integrity

- Assignment submission and its append-only submission-history snapshot now run in one database transaction.
- Quiz attempt updates and their append-only quiz-history snapshots now run in one database transaction.
- Grading a submission and updating its latest history snapshot now run in one database transaction.
- These changes prevent a partial save where the current result is updated but the corresponding history row is missing because a later database statement failed.

## Verification performed

| Check | Result | Scope / limitation |
|---|---:|---|
| Static source audit | **95 checks passed** | Source assertions only; not end-to-end tests |
| JavaScript / JSX parsing | **9 of 9 passed** | TypeScript parser used for syntax validation |
| CSS parsing | **6 of 6 passed** | PostCSS parser; does not verify visual layout |
| Backend JavaScript syntax | **Passed** | `server/src/index.js`, `auth.js`, `db.js`, and scripts |
| Environment preflight | **Passed with dummy values** | Checks format only; no connection attempt or credential verification |
| Production frontend build | **Not completed** | `vite: not found`; project dependencies are not installed in this environment |
| PostgreSQL startup / migrations | **Not tested** | No database connection supplied |
| Real account / role workflows | **Not tested** | Requires a running API and test accounts |
| Browser, mobile, desktop, and Jitsi QA | **Not tested** | No running frontend build / configured Jitsi instance |

The environment preflight used placeholder values solely to verify configuration format. They are not real credentials and were not saved to the project.

## Further risks and work still required

These are not represented as fixed:

1. **Build and runtime validation:** install the declared dependencies in a suitable environment, generate and commit a lockfile, run a production build, then test against a disposable PostgreSQL database before any live migration.
2. **Live database safety:** inspect and back up the actual database and persistent upload disk before deployment. No live backup or restore has been verified in this audit.
3. **Existing public-school visibility:** review current `schools.is_public` values manually. Existing values were intentionally not reset because they may represent deliberate school choices.
4. **Legacy duplicate records:** startup may skip a uniqueness index when legacy duplicates exist. Inspect the startup notices and resolve duplicates through a planned, backed-up data correction.
5. **Multi-instance rate limiting:** login, public-signup, and optional study-integration throttles use in-process memory. They are not shared between multiple web instances; use a shared store before horizontal scaling.
6. **Upload hardening:** extension and client-reported MIME checks are present, but file signatures are not independently verified. Add server-side content inspection and malware scanning before accepting untrusted uploads at larger scale.
7. **Focus-session concurrency:** simultaneous starts from multiple devices can still race and potentially create more than one active focus session for the same student. A transaction lock or partial unique index should be considered after checking existing data.
8. **No individual author profile/timeline:** posts show author attribution but the project still has no dedicated user profile timeline.
9. **No complete password reset / self-service password-change workflow.**
10. **Internal routing remains mostly React state:** not every signed-in workspace page has a stable URL, so refresh and browser Back are not complete for all internal pages.
11. **Study tracking remains split:** manual Study Room logs, focus sessions, and resource-linked reading journeys remain separate records.
12. **Teacher task review still overlaps:** Academic Workspace and Student Progress both contain parts of the task-assignment/review workflow.
13. **CSS cascade debt remains:** repeated selectors and `!important` rules were not broadly rewritten without browser screenshots and visual regression tests.
14. **Large source files remain:** `client/src/main.jsx` and `server/src/index.js` are still large and should be modularised in a separate controlled phase.

## Deployment safety

- No deployment was performed.
- No live database migration was run.
- No table, account, post, grade, class, or uploaded-file collection was intentionally deleted or reset in this round.
- Keep Render's persistent upload disk mounted at `/var/data/uploads` and retain `UPLOAD_DIR=/var/data/uploads` in production.
- Deploy only to a staging environment first, after a verified database backup and upload-volume check.
