# Acedia Business Model & Community Clarity — Round 18

## Applied
- Reframed the public homepage around Acedia as a connected digital home for school communities.
- Clarified the school-first access model: one school workspace subscription covers school leadership, affiliated teachers, students and parents; students and parents are not individually billed.
- Updated the onboarding explanation to distinguish school-affiliated teacher access from the separate independent-teacher subscription route.
- Added an Independent teachers role preview to the public role-exploration tabs.
- Strengthened the homepage's social-community description to include posts, discussions, study groups, group chats, shared resources and school announcements.
- Updated Discover's heading and post-composer language to present it as an educational community rather than only a search directory.
- Added responsive styling for the expanded role preview and updated public messaging.

## Not implemented in this round
The independent-teacher subscription is described in the public product story, but its full transactional workflow is not yet active. The existing backend only supports independent student/parent registration and school-level subscription administration. It does not yet provide an independent-teacher plan checkout, teacher subscription record, payment verification lifecycle, or account conversion from independently paid teacher to school-covered teacher. Those backend changes need a defined independent-teacher price and payment policy before they can safely be enabled. No free independent-teacher access was introduced.

## Preservation and safety
- No database schema or existing records were changed.
- No existing role permissions, school subscription enforcement, community records, uploads, or Jitsi integration were removed.
- No Render settings or live deployment were changed.

## Verification
- Server JavaScript syntax check passed.
- Static source audit passed: 148 checks.
- Frontend production build could not run because dependencies are not installed in this environment (`vite: not found`).
- No live database, browser, role-account or production tests were performed.
