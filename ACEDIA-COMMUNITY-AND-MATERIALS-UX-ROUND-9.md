# Acedia Community and Learning Materials UX — Round 9

## Changes
- Made the School Community composer role-aware: students are prompted to share learning questions and study ideas, while staff retain the school-update/announcement framing.
- Kept the existing text-only posting flow, school audience defaults, and current community API/data model intact.
- Removed the duplicate upload action from the School Learning Materials page. Staff retain one upload action in the page heading; personal uploads remain available from My Library.
- Restricted the School Learning Materials upload shortcut to staff, keeping student/parent views focused on browsing approved school resources.
- Corrected the Learning Materials empty state so it describes the school resource library and does not offer a personal upload action there.

## Verification
- TypeScript JSX transpilation check passed for `client/src/main.jsx` with zero diagnostics.
- No dependency install, production Vite build, database integration test, browser test, or live deployment was performed in this environment.
- Existing database records and API routes were not modified.
