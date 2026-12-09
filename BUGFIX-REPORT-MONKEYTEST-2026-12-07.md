# MonkeyTest confirmed-bug fixes — 2026-12-07

## Changes

1. **School directory search and profile visibility**
   - Added explicit `detailTab` state used by the public school profile tabs; opening a school profile no longer references an undeclared state variable.
   - Search now trims all three user-entered filters, reports loading/errors clearly, validates the API response shape, and explains when no public schools match all filters.
   - Public school query now matches education-level selections against both `education_level` and `school_type`, and searches school type alongside name/description.
   - Profile action has an explicit button type, accessible school-specific name, and stronger visible styling/focus treatment.
   - Public school privacy remains unchanged: only `is_public=TRUE` records are listed.

2. **Create-account route**
   - `/get-started` and `/sign-in` are explicitly routed to the public onboarding component before the authenticated workspace fallback. This ensures the registration form remains reachable even when the browser has an existing session token.

3. **Public homepage contrast**
   - Added a scoped contrast stylesheet for public homepage light sections and directory controls.
   - Kept the blue brand identity; strengthened text, links, CTA, profile action and keyboard focus contrast.

## Regression tests

Added `scripts/regression-bugs.test.mjs` and `npm run test:regressions`. These tests assert the public onboarding route, school search/profile rendering and query conditions, and contrast styling. Existing audit tests were not removed or weakened.

## Verification

- `npm run test:regressions`: 3 passed, 0 failed.
- `npm run audit`: source audit 198 passed; role-workflow audit 67 passed.
- `node --check server/src/index.js`: passed.
- `node --check scripts/regression-bugs.test.mjs`: passed.
- `render.yaml` YAML parse: passed.
- Production Vite build and browser/E2E reproduction: not run because dependencies are not installed in this environment and the live Render host could not be reached from the execution environment. The live database results and WCAG scan therefore still need confirmation after deployment.

## Deployment

Commit this project to the GitHub `main` branch and let Render deploy it. Use the repository-root working directory (blank Root Directory), `npm install && npm run build`, and `npm start` as the service commands. Re-run the exact MonkeyTest flows against the deployed build; do not mark these live checks passed until the report confirms them.
