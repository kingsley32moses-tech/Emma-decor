# Text overlap and responsive layout fix

## Changes
- Prevented page headings and directory headings from colliding with adjacent badges or decorative elements.
- Reworked the Discover Schools hero heading into a responsive grid; the school count moves below the title on narrow screens.
- Removed the Study Room hero's reserved/overlapping text area on tablet and mobile widths.
- Moved the decorative Study Room learning illustration into normal document flow on mobile so it cannot cover copy or actions.
- Added wrapping and min-width safeguards to heading containers.
- Kept the existing React components, API calls, authentication, database, materials and study-session functionality unchanged.

## Verification
CSS source patch applied. A full Vite production build and live desktop/mobile browser review still need to be run in the deployment environment.
