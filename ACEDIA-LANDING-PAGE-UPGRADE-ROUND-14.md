# Acedia Landing Page Upgrade — Round 14

## Scope
Updated the public landing page only. Existing sign-in, registration, school directory, authenticated application routes, and role dashboards were left in place.

## Changes
- Added a six-card platform capability overview covering learning materials, assignments and assessment, schedules and meetings, school management, communication, and progress/reporting.
- Added responsive layouts for the capability overview, including a single-column fallback on very narrow phones.
- Replaced invented numeric sample dashboard values with non-quantified feature labels (Classes / Organise, Learning / Support, Community / Connect) so the preview is clearly illustrative rather than implying real platform-wide statistics.
- Kept the existing role-based preview, role cards, onboarding explanation, school directory callout, help section, and calls to action.
- Added a dedicated stylesheet loaded after the existing homepage styles to limit the scope of visual changes.

## Validation
- `node scripts/source-audit.mjs`: passed 148 existing static checks.
- `node --check server/src/index.js`: passed.
- `node --check server/src/db.js`: passed.
- Homepage source assertions: passed (capability section, six cards, removal of sample numeric stats, stylesheet import).
- Production Vite build: not run. Dependencies were not present and package installation did not complete within the available time. Run `npm install` and `npm run build` before deployment.

This is a source update; it has not been deployed to the live Render site.
