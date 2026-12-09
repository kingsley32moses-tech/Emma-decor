# Acedia School Management Workspace — Round 15

## Purpose
Create a single school-administrator entry point that groups the existing school-management tools by operational responsibility without replacing the existing application shell or duplicating module implementations.

## Implemented
- Added an administrator-only **School Management** navigation entry.
- Added a dedicated responsive management-centre landing page.
- Grouped existing tools into Students & Admissions, Staff & People, Academic Organisation, Daily School Operations, Finance & Fees, Learning Resources, Communication & Community, Reports & Accountability, and School Profile & Governance.
- Each action opens its existing dedicated workspace (for example Academic Administration, School Operations, Finance, Library Circulation, Reports, Audit Log, and Settings).
- Added live summary counts sourced from the existing dashboard and user/class data; no sample statistics are fabricated.
- Preserved role-based navigation and the existing pages/APIs.
- Added mobile layouts for the hub cards and summary metrics.

## Scope and limitations
This round is an information-architecture and navigation upgrade over working existing modules. It does not claim to add payroll, staff leave workflows, procurement, transport fleet management, maintenance ticketing, or asset depreciation. Those require new data models, APIs, permissions, and end-to-end tests and should be built as separate modules rather than represented by non-functional cards.

Finance remains a school-side record of fees, collections and expenses; Acedia does not process or hold school fee payments.

## Validation
- `node scripts/source-audit.mjs` passes 148 existing static checks.
- `node --check server/src/index.js` passes.
- `scripts/preflight.mjs` requires deployment environment variables (`DATABASE_URL` and a 32+ character `JWT_SECRET`).
- Production Vite build was not verified because dependency installation timed out in this environment.
