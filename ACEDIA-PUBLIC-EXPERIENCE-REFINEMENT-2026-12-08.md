# Acedia Public Experience Refinement — 8 December 2026

## Design direction
- Preserve Acedia's blue-and-white identity as the primary visual language.
- Remove the green/teal brand accent from the public landing hero and discovery refinements.
- Keep the public homepage and discovery pages distinct from authenticated workspaces.

## Public homepage
- Reworked the hero treatment with a layered, blue-only background, subtle geometry and stronger text hierarchy so the blue field does not feel empty.
- Refined the classroom image frame and added a compact descriptive overlay without inventing usage metrics.
- Restored a clear white graduation-cap mark on a solid blue rounded-square badge in the public header, footer and hero image caption.
- Reworked the school-directory promotion with a clearer explanation and visual search cues.

## School directory
- Grouped school name, location and education level into clearly labelled fields.
- Added a short instruction explaining that users can use one filter or combine them.
- Added one-click education-level browsing and a clear-filters action.
- Improved mobile stacking, input focus states, result count presentation and profile-card affordance.

## Discover workspace
- Separated the main search action from category browsing.
- Improved category rail, suggestions, result-count hierarchy and section headings.
- Kept category switching and “See all” section navigation intact; no result data or access rules were loosened.

## Verification
- Source audit: 198 checks passed.
- Role-workflow source audit: 67 checks passed.
- Regression tests: 4 passed after adding assertions for category browsing and section navigation.
- JavaScript syntax checks and TypeScript JSX parser check passed.
- Production Vite build and live browser visual review were not run because dependencies are not installed in this environment. MonkeyTest is not required for these source checks; final visual confirmation should still be done after deployment.
