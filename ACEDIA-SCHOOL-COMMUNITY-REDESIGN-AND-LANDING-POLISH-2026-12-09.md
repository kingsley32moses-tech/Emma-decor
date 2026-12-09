# Acedia — School Community redesign and landing-page polish

## What changed
- Replaced the basic School Community composer/feed layout with a school-identified workspace using the authenticated school name, logo (when configured), location, description and school membership counts.
- Added dedicated Home, Discussions, Announcements, Events, Members and Resources views.
- Removed the ambiguous post-destination selector from the School Community composer. Posts created here go to School Community by default.
- Clarified post purpose choices with descriptions and made official announcements available only to administrators and teachers at the API boundary.
- Added Community feed Like and Comment interactions using the existing post reaction/comment APIs, including per-post counts and current-user reaction state.
- Added an upcoming-events view using the existing school events data and retained the full Events workspace for event management.
- Added community guidelines and quick links to Groups, Messages and School Events.
- Improved mobile navigation, post action targets, content wrapping and section layout.
- Removed the decorative blue landing-page navigation divider and the blue underline below the highlighted hero heading.
- Changed the authenticated Overview welcome banner to a light-blue surface with stronger dark text contrast.
- Advanced the service-worker static cache to v7.

## Data and permissions
- No existing post, school, user or group records were deleted.
- Existing School Community, Discover and group destination separation remains intact.
- Official announcement creation is enforced server-side for administrator and teacher roles.
- Comment and reaction access continues to use the existing school/audience and group-membership checks.
- The Members section currently presents school-level member totals and routes to Discover; a dedicated searchable member directory is a separate future implementation.

## Verification
- `node --check server/src/index.js` passed.
- TypeScript JSX/JavaScript syntax transpilation of `client/src/main.jsx` passed.
- Source audit: 215 checks passed.
- Role-workflow source audit: 67 checks passed.
- Regression suite: 23 tests passed.
- Vite production build was attempted but could not run because Vite dependencies are not installed in this working copy (`vite: not found`).
- No live database, deployed Render environment, or role-account browser test was run.
