# EduTrack UI layout audit and alignment fix

## Scope reviewed
Reviewed the application shell and the full set of frontend page/component styles, including the global workspace layout, navigation/sidebar, top bar, page headings, dashboards, learning progress, learning plan, study planner, academic workspace, study room, school discovery, live sessions, notifications, forms, tables, cards and modal overlays.

## Root causes found
1. `learning-progress.css` contained a global `.content > .page-heading` rule. Because component CSS is loaded globally, that rule hid the main page title and its first content block across unrelated sections of EduTrack. It also hid headings when the action area was empty. This caused inconsistent page headers and made content appear to start in the wrong place.
2. The Learning Progress and Learning Plan features reused generic `.lp-task`, `.lp-status` and `.lp-empty` selectors. Their separate styles could override one another depending on stylesheet order, producing inconsistent task cards, status labels and empty states.
3. The workspace shell needed stronger minimum-width and responsive constraints around page headings, heading actions, panels, form controls and nested content to prevent children from forcing their parent wider than the available screen.

## Fixes applied
- Removed the global page-heading override from `learning-progress.css`; page-level headings are now controlled by the application shell.
- Scoped Learning Progress task, status and empty-state rules under `.lp-workspace`, preventing them from leaking into Learning Plan.
- Added a final shared alignment layer for page titles, heading actions, content columns, panels, form controls and nested media.
- Improved narrow-screen heading/action stacking and kept the mobile sidebar/navigation within the viewport height.
- Preserved existing routes, feature components, API calls, data structures and the established EduTrack visual direction.

## Verification
- All frontend CSS files parsed successfully with PostCSS.
- All seven JSX files transpiled without syntax diagnostics.
- `node --check server/src/index.js` passed.
- A full Vite production build and real-device visual testing were not run because project dependencies are not installed in this working copy. Please run the app on desktop and Android before deploying.
