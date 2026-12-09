# Acedia brand rename

The product's user-facing brand has been changed from EduTrack to **Acedia**.

## Updated
- Browser title and description.
- Progressive Web App name and short name.
- Main workspace, landing page, onboarding, Discover, Study Room, Live Sessions, settings and account-facing copy.
- API health identity, API error messages, AI tutor identity and server log labels.
- Package names (`acedia`, `acedia-client`, `acedia-server`).
- New upload/export filenames and Jitsi room/script identifiers.
- Service-worker cache namespace (`acedia-shell-v2`) so clients do not keep the old app shell.
- README and source-audit expectation for the updated product name.

## Intentionally preserved for deployment compatibility
- Render service, database, database user, persistent disk and existing Render URL names in `render.yaml`.
- Environment-variable names, API routes, database schema/table names, existing school records and uploaded-file storage paths.
- Existing local-storage authentication key (`et_token`) so current signed-in sessions are not invalidated by a cosmetic rename.
- Historical audit/changelog documents that describe earlier EduTrack releases.

## Before public launch
- Check domain availability and trademark conflicts in the markets where Acedia will operate.
- If changing the Render service URL later, update `CLIENT_ORIGIN`, allowed origins, OAuth/callback settings (if added), and any external links together.
- Create a final logo and app icons as a separate visual-branding task; the existing graduation-cap mark remains in use for now.

This is a source-level rebrand only. No deployment, database rename, domain purchase or trademark registration was performed.
