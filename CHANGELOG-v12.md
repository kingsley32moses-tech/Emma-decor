# Emma’s Decor MW — v12

## Customer experience and design
- Replaced the small account modal with a dedicated responsive registration/sign-in page.
- “Begin planning” now takes new visitors through customer registration before opening the event planner.
- Split event planning into three distinct stages: occasion selection, styling/material shortlist, and event brief/submission.
- Redesigned occasion cards with stronger imagery, hierarchy, selection feedback and mobile sizing.
- Refined the styling catalogue, selected-event banner, progress indicator, summary and form controls.
- Improved global focus states, card interactions, spacing, borders and shadows for a sharper professional finish.
- Added clear guidance that sample catalogue prices are indicative and dates are not reserved by an enquiry.

## Event workflow and account ownership
- Customer event submission now requires authentication at both the UI and API route.
- Submitted requests are linked to the authenticated customer account.
- Added a customer-facing refresh action and filters for the complete event status lifecycle.
- Improved event progress explanations for submitted, under review, quote prepared, awaiting confirmation, confirmed and declined requests.
- Preserved the existing admin review, proposal creation, customer response and status-notification APIs.

## Deployment and verification
- Updated package version to 1.7.0.
- Server syntax check passed. React JSX syntax parsing passed with zero diagnostics.
- A full Vite production build could not be run here because npm package installation timed out; run `npm install` and `npm run build` before deployment.
