# Learning library: file opening and visual thumbnails

## What changed
- PDF files open in an in-app reader with page navigation, including on narrow/mobile layouts.
- DOCX files are converted to safe, sanitized HTML for in-app reading. Legacy `.doc` files remain downloadable because the browser cannot reliably render that binary format.
- TXT and image files retain their in-app preview paths; all supported files retain authenticated download.
- PDF first-page thumbnails are generated automatically when a new PDF is selected for upload and stored alongside the original file.
- Existing PDFs without a stored thumbnail generate a first-page cover locally in the browser when the library card loads.
- Image uploads use the image itself as their cover.
- Word documents can have a user-selected JPG/PNG/WebP cover thumbnail, which is saved with the document.
- Library cards and Study Room resource cards now show covers or clear file-type treatments instead of identical generic icons.
- `materials.thumbnail_name` is added with an additive `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` migration. Existing records and files are not removed.
- Thumbnail and original-file routes use the same school/visibility checks as the existing material reader.

## Render storage requirement
The existing `render.yaml` configures `UPLOAD_DIR=/var/data/uploads` and mounts the persistent disk at `/var/data/uploads`. If the deployed Render service was configured manually rather than from this blueprint, confirm that its persistent disk is mounted at `/var/data/uploads` and that `UPLOAD_DIR` is exactly `/var/data/uploads`. Otherwise, newly uploaded originals and cover thumbnails may be lost when the service restarts or redeploys.

## Dependencies
The client now uses `pdfjs-dist` for PDF rendering/first-page covers, `mammoth` for DOCX-to-HTML reading, and `dompurify` to sanitize generated HTML before display. The normal Render build (`npm install && npm run build`) installs these declared dependencies.

## Limits
- Legacy `.doc` files are offered as downloads; `.docx` files preview in the browser.
- Word cover images are optional and supplied by the uploader. PDF first pages are generated automatically.
- No external public thumbnail URLs are created. Thumbnail access remains authenticated and school-scoped.
- This source update does not prove that older uploaded files still exist on the currently deployed disk. If the stored file is missing, the server returns a clear 404 and the administrator should check the Render persistent disk and `UPLOAD_DIR` setting.

## Verification status
Server and database JavaScript syntax checks and React JSX transpilation passed. A full dependency install and production Vite build could not be completed in this environment because `npm install` timed out. Live Render storage, database migration, upload, preview and cross-school permission tests still need to be run in staging.
