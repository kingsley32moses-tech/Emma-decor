# PDF Reading Experience Update

## What changed
- PDF resources now open in **Comfortable reading** mode by default.
- PDF text is extracted page-by-page in the background with PDF.js, independently of the original-page canvas renderer. This fixes a state bug where switching pages while in reading mode could leave the previous page's text visible.
- Reflowed text uses a consistent system sans-serif font stack, responsive font sizing, comfortable line height, readable line length, paragraph spacing, and clearer heading/list hierarchy.
- Embedded PDF image objects are extracted where the PDF.js page operator data exposes a supported decoded image format. Extracted figures are shown with the page they came from.
- Users can still switch to **Original PDF** at any time.
- Scanned/image-only pages that have no extractable text automatically fall back to the original page view and show an explanation instead of presenting a blank reader.
- Mobile reader padding, typography, page surfaces, and image sizing have been refined for narrow Android screens; desktop retains a centered reading column.

## Limitations
- PDF text extraction is best-effort. Complex multi-column layouts, equations, unusual fonts, tables, and mixed text positioning may not reflow exactly as authored in the source PDF.
- Extracted illustrations are associated with their original page and shown after that page's reflowed text. Their exact inline position is not reconstructed.
- Some PDF image encodings or masks may not be exposed as directly renderable image data by PDF.js and therefore remain visible only in **Original PDF** mode.
- No AI image search or AI-generated replacement-image service is configured in this project. The reader does not invent or silently substitute a picture when extraction fails.
- Scanned PDFs require OCR for selectable/reflowed text. OCR is not added in this update.

## Verification
- `node --check server/src/index.js` passed.
- TypeScript JSX transpile/parser check for `StudyExperience.jsx` passed.
- CSS brace-balance checks passed.
- A full Vite build and Android/desktop browser testing were not run because dependencies/browser test infrastructure are not installed in this workspace.
