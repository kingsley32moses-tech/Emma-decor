# EduTrack Account Experience & Product Polish

## Applied changes

- Replaced the inert top-bar avatar with an accessible, clickable account menu.
- The account menu displays the current user's identity and offers Profile & account settings, Account & security, and a separate Sign out action.
- Changed the sidebar account control so it opens Settings rather than logging the user out.
- Added image type and 3 MB size validation before upload.
- Added centred square image cropping to 512×512, a preview step, cancel action, and explicit save confirmation.
- Kept the existing authenticated `/api/account/avatar` upload and delete endpoints and existing database storage model.
- Added a consistent avatar presentation across account menu and existing avatar placements.
- Recoloured legacy green CSS tokens to a blue hue while preserving their relative saturation and brightness, aligning old screens with the approved navy/blue/white identity.
- Preserved the existing React/Vite application, API routes, database schema, role model, school scoping, and existing modules.

## Verification performed

- Server JavaScript syntax check: passed (`node --check server/src/index.js`).
- Preflight script syntax check: passed (`node --check scripts/preflight.mjs`).
- Vite config syntax check: passed (`node --check client/vite.config.js`).
- React JSX/JavaScript syntax transpilation check: passed with TypeScript `transpileModule` (zero diagnostics).
- Archive integrity check: performed after packaging.

## Not verified in this environment

- Full Vite production build: dependency installation timed out; do not treat this as a successful production build.
- Live Render/Supabase connectivity and actual avatar upload persistence.
- Browser-level image rendering, crop appearance, account-menu keyboard testing, and desktop/mobile screenshots.
- Live role permission and cross-school isolation acceptance tests.

## Staging acceptance checklist

1. Sign in using an existing account and open the top-right avatar menu.
2. Confirm profile/settings links open Settings and Sign out is the only sign-out action.
3. Choose JPG, PNG, and WebP images; verify invalid formats and files over 3 MB are rejected.
4. Verify the centred square preview, cancel flow, and save flow.
5. Confirm the saved picture persists after refresh and appears in account/avatar surfaces.
6. Repeat on a phone and desktop browser.
7. Test student, teacher, parent, school-admin, and platform-owner access using existing test accounts, ensuring no cross-school data exposure.
8. Verify existing school administration, learning, messaging, and database-backed workflows remain operational.
