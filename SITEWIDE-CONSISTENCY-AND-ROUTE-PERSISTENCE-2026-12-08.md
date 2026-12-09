# Acedia site-wide consistency and route persistence update

## Changes
- Added a shared site-wide surface stylesheet: neutral light page canvas, white work surfaces, restrained borders/shadows, and Acedia blue reserved for meaningful actions/focus/selection.
- Applied the shared surface treatment after the existing page styles so individual feature styles cannot casually override the shared canvas treatment.
- Added URL-backed workspace navigation under `/workspace/<page-slug>`.
- Initial page state is now restored from the current workspace URL rather than always defaulting to Overview.
- Workspace navigation updates browser history; Back/Forward restores the matching workspace page.
- Refreshing a workspace URL restores that page after the existing secure session check completes.
- Unknown workspace URLs fall back to Overview; routes unavailable to the signed-in role redirect to Overview.
- Group Chat uses the Groups URL on reload because the selected group and chat draft are in-memory state; a reload returns to the Groups list rather than an empty chat.
- Expired/missing sessions are redirected away from protected workspace URLs to sign-in.
- Added regression coverage for route persistence and browser history.

## Verification
- Source audit: passed (see scripts/source-audit.mjs output).
- Role-workflow audit: 67 checks passed; static source checks only.
- Regression tests: 7/7 passed.
- Production build: not run; frontend dependencies are not installed in this environment.
- Preflight: could not run because DATABASE_URL and JWT_SECRET are not configured in this environment.
- No live browser, authenticated role-account, or Render deployment test was performed.
