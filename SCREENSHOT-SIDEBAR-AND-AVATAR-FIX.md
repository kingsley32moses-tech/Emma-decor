# Screenshot follow-up: sidebar and avatar fallback

## Changes
- Restored the workspace sidebar to the white-and-blue treatment used by EduTrack's approved white-first design.
- Kept the active navigation state blue, with readable navy/grey labels and blue icon accents.
- Changed the sidebar learning encouragement card to a pale-blue surface with dark, readable text.
- Added a reusable avatar image component for user photos and school logos. If an image URL fails, it now displays a branded initial fallback instead of the browser's broken-image graphic (the green landscape icon visible in the supplied screenshot).
- Applied the fallback to the sidebar, top navigation, account menu, account settings, school logo and message contacts.

## Verification
- React JSX transpilation diagnostics: 0.
- `node --check server/src/index.js`: passed.
- `node --check scripts/preflight.mjs`: passed.
- Production Vite build and live image URL/database tests: not run in this environment.
