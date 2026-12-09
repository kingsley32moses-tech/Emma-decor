# EduTrack — Six-part UI refinement

This update builds on the existing EduTrack Enterprise Design System source. It does not replace the application architecture, routes, authentication, database layer, or existing feature modules.

## Included
1. **Homepage hero refinement:** clearer outcome-led headline and tighter supporting copy while retaining the blue, white and navy identity.
2. **Mobile public navigation:** compact menu control and accessible mobile navigation panel instead of relying on hidden desktop links.
3. **Registration validation:** field-specific feedback and visual highlighting for missing name, invalid email, and passwords shorter than eight characters. Existing entered values are retained.
4. **Interactive role previews:** switchable student, teacher, school leader and parent previews to make the product easier to understand.
5. **Admin mobile navigation:** full-height scrollable drawer, backdrop treatment and safe-area spacing for mobile screens.
6. **Visual polish:** responsive spacing, consistent role preview cards, subtle entrance motion, focus/reduced-motion considerations and smaller-screen refinements.

## Important
- Existing application features and server/database code are preserved.
- The role preview is illustrative marketing UI; it does not create sample records in the database.
- Run the normal Render build and verify the homepage, registration, and logged-in admin drawer on desktop and mobile after deployment.
