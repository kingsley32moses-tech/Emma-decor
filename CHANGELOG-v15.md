# V15 — Full-site contemporary premium redesign

## Scope
A complete visual-system pass across the existing public website, authentication, event builder, customer workspace and business/admin workspace. Existing routes, React components, API calls, database schema, authentication logic and customer data model are intentionally preserved.

## Design direction
- Contemporary premium editorial: warm, confident, distinctive and energetic without childish decoration or dated corporate styling.
- Retains forest green, warm ivory and champagne, with restrained terracotta accents.
- Establishes consistent typography, spacing, surface, border, radius, shadow, button and focus treatments.
- Uses expressive editorial headings with readable sans-serif controls and supporting text.

## Public website
- Refined sticky navigation, editorial hero hierarchy and stronger calls to action.
- Consistent section rhythm, image treatment, service cards, portfolio, process, FAQ and footer.
- Responsive layout changes for tablet and mobile rather than simply shrinking desktop columns.

## Authentication
- Refined split-screen visual, form hierarchy, inputs, validation and reassurance elements.
- Mobile-first reflow for sign-in and registration.

## Customer and business workspaces
- Unified sidebar, header, page heading and dashboard surface system.
- Improved stat cards, panels, event rows, status pills, calendars, filters, tables and empty states.
- Consistent event-builder steps, occasion cards, catalogue cards and selection panel.
- Refined forms, quotations, messages, notifications, inventory, team and admin controls.
- Improved mobile navigation, touch targets, content gutters and stacked layouts.

## Preservation
- No database schema changes.
- No customer/event records deleted or migrated.
- No authentication or API behaviour intentionally changed.
- New stylesheet is imported after the existing stylesheet so the redesign can be maintained separately.

## Validation
- Source-level JSX and CSS checks should be run before deployment.
- Production build and live Supabase/Render checks must be completed in the deployment environment before calling this release production-verified.
