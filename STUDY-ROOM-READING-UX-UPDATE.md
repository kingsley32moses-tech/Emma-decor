# Study Room Reading UX Update

## What changed
- The Study Room hero now tells students exactly what to do and uses a clear **Choose a file to study** action.
- Resource cards in the Study Room now show a prominent **Study now** action.
- Resources in My Library and compact resource lists also expose a visible **Study now** label instead of relying on an unlabeled file click.
- The Study Room introduction now confirms the selected file is ready and explains the reading choices.
- PDF reading now offers a **Comfortable reading** mode that reflows extractable page text into a readable, book-like layout; students can switch back to **Original PDF** at any time.
- TXT content is presented as structured paragraphs, headings and list items rather than a raw preformatted text block.
- DOCX styling uses familiar book typography, stronger heading hierarchy, readable line spacing, and improved lists, tables, blockquotes and images.
- Unsupported formats receive an honest explanation and a direct download action rather than a blank or confusing reader.
- The original PDF view remains available so page layout, diagrams and exact formatting are preserved when needed.

## Supported reading formats in the current implementation
- PDF: original page view and comfortable reflowed text view (when the PDF contains extractable text).
- DOCX: formatted document HTML.
- TXT: structured readable text.
- JPG, JPEG, PNG and WebP: image view.
- Legacy DOC uploads are accepted by the existing upload layer but are not converted into the in-app reading layout by this update; users can download the original.

## Verification
- Server JavaScript syntax check: passed.
- TypeScript JSX transpile/syntax check for `main.jsx` and `StudyExperience.jsx`: passed.
- Static feature checks for the explicit Study actions, PDF reading toggle, PDF text reflow, and removal of raw TXT `<pre>` rendering: passed.
- ZIP integrity: checked after packaging.
- Full Vite production build: not run because project dependencies are not installed in this environment.
- Live database and browser end-to-end testing: not performed.
