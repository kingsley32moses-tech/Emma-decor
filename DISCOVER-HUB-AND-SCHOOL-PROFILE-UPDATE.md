# Discover Hub and School Profile Update

## Discover hub
- Replaced the school-only Discover screen inside the authenticated workspace with a category-first discovery hub.
- Added Everything, Friends & students, Posts, Schools, Teachers, Groups, and Notes & resources categories.
- Selecting a category immediately browses available results; entering a search term is optional.
- Added an authenticated `/api/discover` endpoint. Student/teacher/group/post/resource results are constrained to the signed-in school and existing visibility rules. Public school listings include only schools marked public.
- Search results link into existing group, material, messaging and public-school workflows rather than creating duplicate features.

## Posts and student safety
- The Discover composer and School Community composer are text-only.
- Video and file uploads are explicitly rejected by the community-post endpoint; the current post schema stores text only.
- Student-facing warnings explain that posts should remain useful, respectful and learning-focused, and that inappropriate posts may be removed or reported to school staff.
- Existing school audience and role visibility rules remain in place.

## School directory and profile
- Public school profile sections are now presented as Overview, Programmes, Facilities, News & events, and Contact tabs.
- School identity is presented as an official brand panel with a larger logo tile, distinct from a personal user avatar.
- School cover imagery remains a separate banner.
- Responsive styling supports horizontal scrolling of profile tabs on small screens and stacked result cards on phones.

## Validation
- `node --check server/src/index.js` passed.
- TypeScript JSX parser diagnostics for `client/src/main.jsx`: 0.
- Full Vite production build was not completed: dependency installation timed out in this environment.
- Live database/API, role-based access and browser/device visual tests remain required before deployment.
