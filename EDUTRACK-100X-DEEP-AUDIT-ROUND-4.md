# EduTrack — 100x Deep Audit, Round 4

## Scope and source

This pass starts from the actual `EduTrack-Deep-Audit-Round-3.zip` project. It retains the existing React/Vite frontend, Express API, PostgreSQL schema, user and school model, upload directory, and Render deployment configuration. It is a controlled audit and patch pass, not a rebuild.

The review focused on complete multi-step workflows, database concurrency, tenant boundaries, file-upload trust, authentication response handling, and edge cases where otherwise valid data can become inconsistent.

## Findings fixed in this round

### 1. Focus-session start concurrency

**Finding:** the previous implementation queried for an active focus session and then inserted a new one as separate operations. Two devices could both observe no active session and create overlapping sessions for one student.

**Change:** focus-session creation now runs in a transaction and locks the learner row with `FOR UPDATE` before checking or inserting. This serialises starts for the same learner across app instances using the same PostgreSQL database. Legacy duplicate active sessions are reconciled by retaining the newest active session and marking older active sessions abandoned. Starting a focus session and changing its linked task to `in_progress` now share the same transaction.

### 2. Resource-study journey concurrency

**Finding:** resource-journey creation had the same check-then-insert race for the same learner and resource.

**Change:** journey start now locks the learner row in a transaction, reconciles older duplicate active/paused journeys for that resource, returns the surviving journey if one exists, or inserts one new journey.

### 3. Reading-progress consistency

**Finding:** updating a journey's page position and updating the learner's saved resource progress were separate database writes. A failure between them could leave the two records inconsistent.

**Change:** both writes now run in one transaction. The endpoint rejects a supplied total-page count that is invalid or lower than the current page, and returns a conflict if the journey is no longer active or paused.

### 4. Study-group creation integrity

**Finding:** group creation inserted the group and creator membership separately. If the membership insert failed, the API could return an error while leaving a group with no creator membership.

**Change:** group creation and creator membership now commit or roll back together. Unique-name conflicts still return a clear 409 response; unexpected database failures reach the central error handler.

### 5. Existing-account school transfer race

**Finding:** an existing EduTrack account could have pending join requests at multiple schools. Two schools approving different requests concurrently could move the same account more than once, leaving one approved application inconsistent with the account's final school.

**Change:** approvals for an existing account now acquire a PostgreSQL transaction-scoped advisory lock keyed by the user ID before locking the request row. When one move is approved, other pending move requests for that account are closed as rejected in the same transaction. This matches the current data model, where a user belongs to one school at a time; it does not introduce multi-school memberships.

### 6. Identity response caching

**Finding:** `/api/auth/me` is registered before the global authenticated-API cache middleware, so it did not inherit the `Cache-Control: no-store` policy applied to later authenticated API routes.

**Change:** the identity endpoint now explicitly sets `Cache-Control: no-store` before returning account and school details.

### 7. File-upload content verification

**Finding:** the previous upload validation relied on filename extensions and browser-reported MIME types. Those values can be spoofed.

**Change:** added server-side signature checks for PDF, legacy DOC, DOCX ZIP containers, JPEG, PNG, and WebP, plus basic text-file checks. The checks are applied to profile pictures, school logos, learning-task evidence, shared learning materials and thumbnails, and academic documents. Invalid uploads are removed before returning an error.

**Limitation:** signature checks are not malware scanning, full DOCX package validation, archive-bomb detection, or a replacement for a managed file-scanning service. Those remain production hardening tasks.

### 8. Grade-band continuity

**Finding:** grade-scale validation accepted a one-percentage-point gap between bands. Since assessment percentages and averages can be fractional, values in that gap could receive no grade.

**Change:** grade bands must now be contiguous at two-decimal precision, with the next band's minimum exactly 0.01 above the previous band's inclusive maximum.

## Files changed

- `server/src/index.js` — transaction/concurrency fixes, school-move approval locking, identity cache policy, upload signature validation, grade-band validation.
- `scripts/source-audit.mjs` — expanded source assertions from 95 to 109 checks.
- `EDUTRACK-100X-DEEP-AUDIT-ROUND-4.md` — this report.

No frontend component, existing database record, user account, school, class, post, grade, or uploaded file was intentionally deleted or reset. Database changes in this round are runtime query changes; no new schema migration was required.

## Verification performed

| Check | Result | Meaning / limitation |
|---|---:|---|
| Static source audit | **109 checks passed** | Source assertions, not runtime integration tests |
| Backend JavaScript syntax | **Passed** | Node syntax check for `server/src/index.js`, `db.js`, and `auth.js` |
| JSX parsing | **7 / 7 passed** | TypeScript JSX parser; not a Vite build |
| CSS parsing | **6 / 6 passed** | PostCSS syntax parse; not visual regression testing |
| Relative import resolution | **14 / 14 passed** | All checked relative imports resolve to existing files |
| ZIP integrity of source archive | **Passed** | Round 3 source ZIP passed `unzip -t` before edits |
| Dependency installation | **Not completed** | `npm install --ignore-scripts --no-audit --no-fund` timed out in this environment |
| Production frontend build | **Not completed** | `vite: not found` because dependencies could not be installed |
| PostgreSQL migrations/startup | **Not tested** | No disposable or live PostgreSQL database was available |
| Concurrent-request tests | **Not executed against PostgreSQL** | Locking logic is source-reviewed and statically asserted; actual concurrency test remains required |
| Real role workflows | **Not tested** | Requires seeded test accounts and a running API |
| Browser/mobile/desktop/Jitsi QA | **Not tested** | No production frontend build or configured Jitsi environment |
| Backup/restore | **Not verified** | No database or persistent upload-volume backup was supplied |
| Deployment | **Not performed** | No live environment was changed |

## Important remaining risks

1. Install dependencies in a network-enabled development environment and create a committed lockfile before release.
2. Run the migrations and the complete role/workflow test matrix against a disposable PostgreSQL database.
3. Add integration tests that launch simultaneous focus starts, journey starts, and school-move approvals to verify the locking behavior under real contention.
4. Add malware scanning and deeper DOCX/archive validation before accepting larger volumes of untrusted uploads.
5. Review legacy `schools.is_public` values and any duplicate legacy records before deployment, as documented in earlier audit rounds.
6. In-memory rate limits remain unsuitable for multiple horizontally scaled API instances.
7. Existing design debt remains: no complete password reset/change flow, internal route state is not fully URL-addressable, study tracking is split across systems, staff task workflows overlap, and the large frontend/backend source files remain monolithic.
8. No live backup or restore was verified. Preserve Render's persistent upload disk at `/var/data/uploads` and keep `UPLOAD_DIR=/var/data/uploads` configured.

## Release recommendation

Treat this package as a deeper code-reviewed staging candidate, **not a production-certified release**. Install dependencies, build the frontend, run migrations on a disposable database, test concurrency and all role workflows, inspect the persistent upload disk, and verify a restorable backup before any production deployment.
