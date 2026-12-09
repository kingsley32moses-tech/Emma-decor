# EduTrack Design Refinement v3

This release applies a coordinated presentation-only refinement across the existing EduTrack project.

## Visual changes
- Unified the public homepage, onboarding, authentication and authenticated workspace around white surfaces and dark forest-green accents.
- Removed remaining blue homepage accents from calls to action, links, role cards, section markers and focus states.
- Standardised workspace navigation, headings, typography, buttons, cards, forms, tables and status indicators.
- Improved empty-state contrast and reduced unnecessary empty-state height.
- Refined subscription layout and made the inactive-subscription notice visually quieter while retaining its message and dismissal control.
- Improved Study Room, study history and study form surfaces.
- Improved small-screen navigation, page spacing, card density, grids and overflow handling.
- Updated the browser theme color to the EduTrack forest green.

## Preserved
- React application structure and routes.
- Existing API calls and server implementation.
- Supabase/database connection code and schema.
- Authentication, role permissions and account flows.
- Subscription status, payment verification and activation logic.
- Student, teacher, assignment, quiz, study, library and school operations behavior.

## Verification
- ZIP archive integrity is checked after packaging.
- A production build has not been verified in this environment because dependency installation did not complete before timeout. Run `npm install` and `npm run build` in the project root before deploying.
