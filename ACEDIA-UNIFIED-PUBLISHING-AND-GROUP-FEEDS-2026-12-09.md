# Acedia Unified Publishing & Group Feeds — 9 December 2026

## What changed

- Added an additive `destination_type` field to community posts (`school`, `discover`, `group`) and an optional `group_id` relationship. Existing rows retain their IDs and migrate to `school` by default; no post records are deleted or rewritten.
- Split the School Community feed from Discover. The School Community endpoint returns only `school` destination posts; Discover search returns only `discover` destination posts.
- Added group-scoped post creation and reading endpoints. Both require current group membership. Group posts are not returned in School Community or Discover feeds.
- Added a Posts / Chat split inside each group workspace. Posts are the organised group updates; Chat remains the ongoing conversation and Meetings remain separate.
- Added explicit destination choice to the School Community composer and explicit Discover destination to the Discover composer.
- Post cards show author, account role, timestamp, destination and audience. Edited status remains visible.
- Restricted edit and delete actions to the original author. School administrators receive a separate moderation-removal action with a required reason and an audit record.
- Group post authors can edit or delete their own group posts; school administrators can use audited moderation removal.
- Added group membership checks before group-post reactions and comments.
- Advanced the service-worker cache version to `acedia-static-v6` so deployed assets refresh.

## Database safety

All schema changes are additive `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`, new indexes, and a new moderation table. Existing community posts are preserved. Existing posts receive the new default destination `school`, keeping them in the School Community rather than unexpectedly exposing them in Discover.

## Verification

- Server JavaScript syntax check: passed.
- Source audit: 208 checks passed.
- Role-workflow source audit: 67 checks passed.
- Regression tests: 23 passed.
- Frontend production build was not verified in this environment because dependency installation timed out. Static checks are not a substitute for a deployed database and live account integration test.

## Deployment note

Deploy the updated source normally. The existing database initializer applies the additive schema changes at server startup. Verify the Render deployment logs for successful database initialization before testing posts with separate student, teacher and administrator accounts.
