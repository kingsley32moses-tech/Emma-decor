# Emma's Decor MW v13 — Celebration-led experience and account repair

## Customer experience
- Changed the main planning call-to-action to open the event planner directly. Customers can explore the occasion and styling steps before being asked to create an account.
- Account creation is requested only at the final event submission step, after the customer has provided the event brief. The in-progress form remains in React state while the customer creates the account and returns to the final review step.
- Reworked the homepage copy to sound welcoming and celebration-focused rather than administrative.
- Added a celebration message ribbon and warmer visual rhythm across the homepage.

## Account creation and password usability
- Added a Show/Hide password control to the password field.
- Added a confirm-password field for new accounts and client-side matching validation.
- Added inline account errors instead of relying only on a temporary toast.
- Improved handling of non-JSON API responses, missing session payloads and network errors.
- Kept the existing `/api/auth/register` and `/api/auth/login` endpoints and existing password hashing/database model unchanged.

## Design
- Preserved the forest-green, ivory and champagne identity while introducing restrained blush/terracotta warmth for a more celebratory feel.
- Improved hero scale, image overlays, service cards, portfolio surfaces, buttons, mobile account layout and interaction states.
- Added image fallback handling for photo `<img>` elements when an external image fails.
- Added reduced-motion support.

## Important deployment notes
- This update does not change the database schema and does not require a database migration.
- Account creation still requires the production API to be running and `DATABASE_URL` to point to the active Supabase PostgreSQL database. If account creation returns a server/database error, inspect Render logs and `/api/health`; the UI now displays the returned error inline.
- The complete Vite production build was not run in this environment because npm package installation timed out. JSX was parsed/transpiled with the installed TypeScript compiler; backend JavaScript syntax was checked with Node.
- Customer event submissions remain subject to business review. A submitted enquiry is not a confirmed booking until the business approves it and communicates final arrangements.
