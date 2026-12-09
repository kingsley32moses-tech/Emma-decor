# Study Room mobile reading and content-aware questions

## Changes
- Added a clear mobile Study Room navigation bar: Read, Tutor, Questions, and Notes.
- Each mobile section now uses the available screen area rather than compressing AI, recall questions, and notes into a short sidebar.
- The document reader keeps a dedicated scroll area, larger phone typography, and responsive page controls.
- Recall prompts are generated from the current page's extracted paragraph/list text and heading. They quote or refer to text actually present on that page rather than repeating generic questions.
- When a page has no reliable extracted text, EduTrack explains why content-based questions are unavailable instead of inventing questions.
- Added visible Saving… state for page notes.

## Verification
- All frontend JSX files passed TypeScript transpilation checks.
- Server JavaScript syntax check passed.
- Study Room stylesheet brace balance passed.
- Full Vite production build and live Android/desktop browser testing were not run in this environment.
