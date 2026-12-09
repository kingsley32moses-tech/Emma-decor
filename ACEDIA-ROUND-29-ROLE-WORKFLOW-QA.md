# Acedia Round 29 — Role workflow QA foundation

## Changes
- Added `scripts/role-workflow-audit.mjs`, a dependency-free Node.js static guard audit for student, teacher, parent and school administrator API boundaries.
- Added checks for assignment publishing/submission/history, teacher class scoping, parent verified-child access, learning-task ownership/evidence, finance admin restrictions, and private notification scoping.
- Integrated the role-workflow audit into `npm run audit`, so future builds run both the general source audit and role-workflow guard audit.

## Verification
- The checks are static source-contract checks, not authenticated API/browser integration tests.
- Live PostgreSQL, four real test accounts, cross-school isolation, and end-to-end browser flows still require a configured test environment.
