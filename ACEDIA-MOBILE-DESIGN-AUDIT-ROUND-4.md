# Acedia — Mobile Design Audit & Correction Round 4

## Scope

This round responds to five real-device screenshots supplied by the project owner. The review identified visible mobile layout defects in the Teacher Academic Workspace, School Contacts/Messages, and Study Room.

## Findings and corrections

1. **Teacher Academic Workspace navigation:** section labels compressed and visually collided. Navigation now remains on one line, scrolls horizontally, and keeps each tab at its intrinsic width.
2. **Student directory table:** the first directory table was missing its intended table class, so its columns collapsed and headings broke into individual letters. It now uses the same explicit table styling as the rankings and monitoring tables, with a horizontal scroll viewport on narrow screens.
3. **School Contacts/Messages:** mobile contact and conversation panels could visually compete for the same space. The mobile layout now stacks them in normal document flow, gives empty states controlled heights, and makes the message composer full width.
4. **School Information Centre:** mobile tables retain readable column widths and scroll within their own panel. Stats and cards collapse to two columns or one column as appropriate.
5. **Study Room:** the active-session controls are kept in normal layout flow on phones, with separate reader/support regions and full-width touch controls to avoid obscuring the reading content.
6. **Small-screen resilience:** filter controls, panel headers, and content containers receive min-width safeguards to prevent squeezed labels and accidental page-wide overflow.

## Files changed

- `client/src/AcademicWorkspace.jsx` — applied the missing student-directory table classes.
- `client/src/acedia-mobile-layout-round4.css` — new final responsive correction layer.
- `client/src/main.jsx` — loads the correction layer after feature styles.
- `scripts/source-audit.mjs` — added Round 4 regression assertions.

## Safety

- No backend or database changes.
- No existing user, school, class, grade, post, resource or upload data changed.
- No deployment performed.

## Verification

- Existing static source audit plus six Round 4 regression assertions.
- JSX parsing and CSS parsing should be run in a dependency-enabled environment before release.
- This environment did not have project dependencies installed, so no Vite production build or authenticated browser run was claimed.
- The supplied screenshots are from a phone-sized viewport; the corrections are targeted at those failures. A full role-by-role browser walkthrough remains necessary at 320px, 360px, 390px, 768px, 1024px and desktop widths.
