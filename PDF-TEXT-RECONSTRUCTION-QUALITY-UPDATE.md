# PDF text reconstruction quality update

## Why the previous reader was unreliable

The previous implementation grouped PDF text fragments by approximate vertical position and joined every fragment with a space. That could merge separate columns, add incorrect spaces, damage words split into fragments, and flatten the page into poorly structured paragraphs.

## Changes in this update

- Rebuild lines using PDF text coordinates, actual fragment widths, baseline proximity, and horizontal gaps.
- Preserve paragraph boundaries using vertical spacing, indentation, and font-size changes.
- Detect repeated central gutters and read common two-column pages down the left column before the right column.
- Use PDF font-size and bold metadata as heading clues instead of relying mainly on all-uppercase text.
- Keep list items separate from paragraphs.
- Use the reconstructed text for document search and AI study context, so these features no longer use a separate naive text join.
- Check for empty, very short, replacement-character, and private-use-character text layers. When extraction looks unreliable, do not display it as if it were correct; show the original PDF page instead.
- Keep one consistent system-font reading style, with restrained heading hierarchy, controlled line length, and mobile-specific sizing.

## Important limits

This is a layout-aware reconstruction of the PDF's existing selectable text layer. It cannot recover words that were never encoded correctly in the PDF, nor can it read image-only/scanned pages. Those cases are deliberately sent to the original-page view rather than presenting guessed text. OCR is not included in this update; adding OCR would require a separately tested OCR engine and language data, and OCR output must be treated as fallible and checked against the source page.

## Verification

- JSX transpilation diagnostics: passed for the edited Study Room component.
- Synthetic reconstruction checks: passed for a multi-line paragraph, heading, list item, and two-column reading order.
- Full Vite production build and live Android/desktop browser tests: not run because project dependencies are not installed in this workspace.
