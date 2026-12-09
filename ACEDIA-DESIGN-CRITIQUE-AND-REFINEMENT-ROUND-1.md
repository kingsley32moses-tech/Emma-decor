# Acedia — Whole-Website Design Critique & Refinement (Round 1)

**Scope:** Visual design and responsive presentation only. No API, database, authentication, permission, or product-workflow behaviour was intentionally changed.

## Executive assessment

The existing product already had several well-developed feature areas, particularly the Study Room reader, Discover, Learning Plan, Study Planner, Academic Workspace, school directory, and live-class screens. The main weakness was not a lack of individual styling; it was a lack of one consistently enforced design system across the complete product.

The previous UI had accumulated a large cascade of historical refinements. The primary global stylesheet contains approximately **3,416 selectors**, **1,759 unique selector strings**, and **670 repeated selector strings**. The Study Room stylesheet contains **409 selectors**, **71 repeated selector strings**, and **264 `!important` declarations**. Those figures are not automatically defects, but they make future visual changes harder to reason about and increase the chance that one page's refinement unexpectedly overrides another page.

The work in this round therefore introduces a final, separate visual layer rather than attempting a risky rewrite of the existing feature stylesheets.

## Design findings and priorities

### High priority — inconsistent visual language

- The workspace shell, feature pages, public landing page, onboarding, and account surfaces used several generations of blue, green, navy, and neutral tones.
- Panels, cards, tabs, buttons, status pills, and form fields did not consistently share the same radius, border, shadow, spacing, or typography scale.
- Some feature areas had a polished visual identity of their own but did not feel like parts of the same product.

**Changes:** Introduced shared Acedia tokens for ink, muted text, canvas, surfaces, borders, blue and teal accents, radii, shadows, and focus rings. Harmonised the app shell, dashboard, forms, cards, status pills, tables, modals, directory, community, messaging, notifications, live classes, learning workspaces, and study planner.

### High priority — small-screen navigation and controls

- The legacy responsive rules hid the workspace search field on tablet and mobile widths.
- Some shared controls and action buttons were smaller than comfortable touch targets.
- The mobile shell needed a predictable spacing and typography scale while retaining the existing off-canvas navigation behaviour.

**Changes:** Restored the workspace search field at tablet and phone widths, standardised key controls around a 40–45px minimum height, refined compact page headings, card spacing, mobile dashboard layout, and safe-area bottom padding. The existing navigation open/closed behaviour is preserved.

### Medium priority — readability and accessibility

- Some muted labels and metadata were too light for small text on light surfaces.
- Keyboard focus styling was not consistent across all shared controls.
- Reduced-motion handling was not applied consistently across all components.

**Changes:** Darkened the shared muted text token, added consistent visible focus rings to keyboard-accessible controls, improved input placeholder and validation contrast, and added a global reduced-motion safeguard.

### Medium priority — public and account experience

- Public and onboarding surfaces had older green/blue styling that diverged from the internal Acedia workspace.
- Auth panels and public sections had inconsistent spacing and button treatment.

**Changes:** Aligned public navigation, landing hero, login panel, onboarding cards, progress indicators, and role selection states with the Acedia blue identity while preserving their existing structure.

### Special case — Study Room

The Study Room is a deliberately immersive reader with complex desktop/mobile layouts and a large number of existing targeted overrides. A broad rewrite would be risky without running the complete application and testing real PDF, document, tutor, notes, and mobile-navigation interactions.

**Changes:** Refined supporting resource/history/growth surfaces and their hover/focus treatment, but deliberately retained the existing reader layout and its detailed responsive rules. Its large cascade remains technical design debt for a future isolated refactor.

## Files changed

- `client/src/acedia-design-system.css` — new design-system and cross-product refinement layer.
- `client/src/main.jsx` — imports the new visual layer after the existing global stylesheet.
- `client/index.html` — updates browser theme colour to the Acedia primary blue.
- `client/public/manifest.webmanifest` — aligns the installed PWA theme colour with the same brand colour.

No feature component logic, backend source, database migration, authentication, permissions, API routes, upload handling, or user records were changed in this design-only round.

## Verification performed

- Existing project source audit: **114 static assertions passed**.
- CSS parser: all **7 CSS files** parsed with **zero CSS parse errors**.
- PWA manifest: valid JSON.
- Design stylesheet import and file path: verified.
- Browser layout smoke test: representative workspace shell rendered with Chromium at **320, 360, 390, 768, 900, 1024, and 1440px** viewport widths. The document did not horizontally overflow at any tested width; the off-canvas sidebar remained closed by default; workspace search remained visible.
- Desktop and mobile screenshots were inspected using a static fixture built from the real workspace shell class names and styles.

## Verification limitations

- The complete React application was not run because project dependencies are not installed in this environment. An `npm install` attempt timed out, so a production Vite build could not be completed.
- The screenshots are representative shell fixtures, not screenshots of authenticated live pages with real API data.
- Every role-specific page, real modal, PDF/document reader, live meeting, and every long table still needs a browser walkthrough in a running application.
- No live deployment or production data was touched.

## Recommended next design pass

1. Run the application with its real dependencies and capture role-specific screenshots for Student, Teacher, Parent, and Admin.
2. Review every route at 1440px, 1024px, 768px, 390px, and 320px, including empty, loading, error, and long-content states.
3. Refactor the legacy CSS cascade gradually, starting with repeated global selectors and then the Study Room's `!important` rules, with screenshot regression checks after each page group.
4. Review contrast and keyboard navigation against WCAG 2.2 AA in the actual running app.

**Conclusion:** This round establishes a more consistent Acedia visual system and improves the shared desktop/mobile shell without changing product behaviour. It is a design refinement release, not a claim that every page has completed live visual QA.
