# Library upload and navigation correction

- Added a dedicated **Upload files** action inside My Library; the upload flow now defaults to private/personal visibility.
- File name is suggested automatically from the selected file. Subject is optional and defaults to General.
- Upload submission now validates the selected file, sends the file and optional cover in multipart form data, requires a server-created record ID, and returns the user to My Library after success.
- Library ownership filtering now uses the stable uploader user ID rather than the editable display name.
- Server upload validation accepts common Android/browser PDF MIME variants when the filename extension is on the supported allowlist.
- Removed the app's fixed mobile bottom navigation. The existing sidebar menu is the single workspace navigation system.
- Replaced the large duplicate Library intro heading with a compact toolbar. Existing document names remain visible because they identify the saved resources; records whose physical files were already lost are not automatically deleted.

## Verification

- `node --check server/src/index.js` passed.
- TypeScript JSX parser syntax check for `client/src/main.jsx` passed.
- Full Vite production build could not be run because dependency installation timed out in this environment.
- Live upload, database persistence and Render storage still require deployment testing against the user's configured service.
