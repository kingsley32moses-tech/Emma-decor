# Acedia Community Social Post Composer — Round 13

## Implemented
- Added image support to Community and Discover post composers.
- Images are resized in the browser and converted to WebP before submission.
- Server validates image data URLs and enforces a 4 MB stored-image ceiling.
- Added post background themes: default, blue, rose, green, lavender and sand.
- Added lightweight bold and italic text-markup controls in Discover's composer.
- Added image preview and remove controls before publishing.
- Community and Discover feeds render post images and selected background themes.
- Existing post records are preserved through additive `image_data` and `background_style` database columns.
- Increased JSON request size to support optimised image data.

## Compatibility and safety
- Existing text-only posts remain valid and render with the default appearance.
- Existing audience, category, scheduling, pinning and author/admin permissions remain in place.
- Image-only posts are supported without showing placeholder text in the feed.
- Only JPG, PNG, WebP and GIF data URLs are accepted by the post endpoint; browser uploads are optimised to WebP.

## Validation
- `node --check server/src/index.js` — passed.
- `node --check server/src/db.js` — passed.
- `node scripts/source-audit.mjs` — passed, 148 static checks.
- `npm run build` — not run successfully because Vite dependencies are not installed in this environment (`vite: not found`). An install attempt timed out.
- `scripts/preflight.mjs` — blocked because deployment environment variables `DATABASE_URL` and `JWT_SECRET` are not available in this environment.

This is a source update, not a live deployment. Apply the ZIP to the existing project and deploy so the additive database migration can run.
