# EduTrack profile pictures and school logos

## Included
- Students, teachers, parents and administrators can upload or remove their personal profile picture from Settings.
- JPG, PNG and WebP images are accepted, with a 3 MB upload limit.
- Profile pictures appear in the top bar, sidebar account area and permitted school messaging contacts.
- School administrators can upload or remove a school logo from School Profile.
- School logos appear in the school workspace and public school directory/profile when the school profile is published.
- Images are stored using random filenames; media endpoints verify school ownership. Avatar image URLs use signed, time-limited access tokens.
- Existing database deployments receive additive `avatar_file` and `logo_file` columns during the existing startup migration. No existing records are deleted and no separate migration command is required.

## Render storage requirement
The current upload implementation stores files in the server upload directory. Render's ordinary service filesystem is ephemeral. To keep pictures and logos after redeploys/restarts, attach a Render persistent disk and set `UPLOAD_DIR` to its mount path (for example `/var/data/edutrack-uploads`). Existing material uploads should also use the same persistent directory. Without a persistent disk or external object storage, uploaded files may disappear after a redeploy.

## Verification
- `node --check server/src/index.js`: passed.
- `node --check server/src/db.js`: passed.
- TypeScript JSX transpile syntax diagnostics for `client/src/main.jsx`: zero.
- Full Vite production build and live upload testing were not run in this environment.
