# EduTrack visual detailing update

This refinement adds a more considered visual finish to the public-facing homepage while retaining the existing page structure and independent EduTrack identity.

## Included
- Subtle grid and radial-light treatment behind the hero.
- Refined hero kicker, image framing and restrained image label treatment.
- Consistent section markers and editorial details.
- Role-card accent rails and hover states.
- More intentional process-step markers and directory callout detailing.
- Visible keyboard focus treatment and reduced-motion support.

## Scope and safety
This is a presentation-only CSS update. It does not change account roles, onboarding steps, registration payloads, authentication, API routes, database schema, school approvals or stored data.

## Verification
CSS brace balance and archive integrity should be checked after packaging. A full Vite production build remains to be run in an environment with dependencies installed:

```bash
npm install
npm run build
```
