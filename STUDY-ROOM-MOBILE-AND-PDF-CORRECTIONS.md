# Study Room mobile and PDF corrections

## Changes
- The mobile Study Room now uses three explicit regions: a scrollable document reader, a separately scrollable support panel, and a session-control footer that remains in its own layout row. This prevents the footer from covering the AI composer and recall questions.
- The mobile document toolbar is arranged into clear rows. Search uses the available width, the Find action remains visible, and page/view controls receive usable touch targets.
- The mobile header hides the download button label while retaining its icon, preventing the label from wrapping vertically in a narrow header.
- PDF text reconstruction now identifies dotted table-of-contents leaders and preserves those entries as individual rows rather than treating them as ordinary paragraph text.
- PDF text quality checks now reject replacement characters, private-use glyphs, placeholder-square glyphs, and control characters more aggressively. When those appear, the app falls back to the original PDF page instead of presenting visibly corrupted extracted text as readable content.
- Empty days in the weekly planner are compact and no longer reserve large blank card bodies.

## Validation
- All frontend JSX files passed TypeScript transpilation checks.
- Synthetic PDF reconstruction test preserved a dotted contents entry as one clean entry.
- Synthetic corrupted-text test correctly returned a low confidence score and fallback warning.
- Server JavaScript syntax check passed.
- CSS brace-balance checks passed.
- ZIP integrity checked after packaging.

## Not completed / limitations
- OCR is not added. Image-only/scanned PDFs still require the original PDF view or a future OCR feature.
- A full Vite production build and real Android/desktop browser testing were not run because project dependencies are not installed in this working copy.
