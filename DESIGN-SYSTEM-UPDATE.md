# EduTrack Enterprise Design System Update

## Design direction
EduTrack now uses a consistent enterprise education-platform visual language: white surfaces, deep navy typography, restrained blue accents, cool neutral backgrounds, subtle borders and measured elevation.

## Shared visual tokens
- Deep navy: `#142B45`
- Secondary navy: `#1D3C5E`
- Brand blue: `#246FCE`
- Strong blue: `#185BB0`
- Blue-tinted surface: `#EDF4FD`
- Main canvas: `#F5F7FA`
- White surface: `#FFFFFF`
- Main text: `#20334A`
- Body text: `#53657A`
- Borders: `#E1E8F0`

## Surfaces covered
- Public homepage and school directory
- Sign-in, registration and guided onboarding
- Main application shell, sidebar, top navigation and page headings
- Dashboard, statistics, tables, lists, forms, modals and empty states
- Study Room, library, assignments and quizzes
- Community, groups, events and messages
- School administration, operations, reports and finance
- Subscription and platform-owner administration
- Responsive desktop, tablet and mobile layouts

## Implementation boundaries
This is a presentation-layer update. React workflows, API endpoints, authentication, roles, database schema, school membership rules, payment logic and Render configuration were not intentionally changed.

## Verification
- JSX transpilation/parser check: passed (zero diagnostics).
- CSS parser check: passed.
- Server JavaScript syntax checks: passed.
- Full Vite production build: not run because dependency installation could not complete in this environment (npm registry request timed out; offline cache did not contain the workspace dependencies).
- Live Render and real-device visual testing: not performed. Please deploy to a preview or staging service and verify each role on desktop and mobile before production rollout.
