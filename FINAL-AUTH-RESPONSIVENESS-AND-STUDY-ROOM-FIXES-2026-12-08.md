# Acedia — Authentication, Interaction Feedback and Study Room Fixes
Date: 8 December 2026

## Changes
1. Successful login and registration now replace the public auth URL with `/` after receiving the authenticated session. Previously, the app unconditionally rendered PublicAccess on `/sign-in` and `/get-started`, even after setting the token and user, preventing transition into the workspace.
2. The registration wizard now uses a real HTML form with submit handling on the review step. Step-navigation and role-selection controls remain non-submit buttons. The final create-account action is disabled while the request is in progress.
3. On reload with a saved token, the app displays a session-restoration screen while `/auth/me` and workspace data are being loaded instead of briefly showing the public homepage.
4. Added visible pressed-state and keyboard-focus feedback for buttons and controls.
5. Increased the mobile Study Room focus timer panel and timer typography so the focus feature is more prominent.

## Verification
- `npm run test:regressions`: 6 tests passed.
- `npm run audit`: 202 source checks and 67 role-workflow checks passed.
- JSX/JavaScript TypeScript parser check: passed with no diagnostics.
- Production Vite build: not run; dependencies are not installed in this working environment.
- Live sign-in, registration and reload behaviour: not tested against the deployed Render service. Deploy this package and verify with real accounts.

## Important
These changes fix the identified client-side routing and form semantics. They cannot repair an account that is rejected by the live database or reduce server/network latency. If authentication still fails after deployment, capture the exact on-screen error and the Render server log for `/api/auth/login` or the relevant registration endpoint. Never share passwords or API secrets.
