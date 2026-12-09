# Acedia homepage colour restoration — 7 December 2026

## Scope
Restored the public homepage's established blue-and-white identity without changing authenticated workspace styling, page content, navigation, API behaviour, or business rules.

## Changes
- Restored the deep-blue public hero gradient, white/light-blue hero typography, and strong blue primary actions.
- Restored blue-toned directory promotion and pale-blue help section with white FAQ cards.
- Restored blue/white navigation branding and footer colours.
- Explicitly fixed the secondary hero action so its label and icon remain white and visible against the dark hero.
- Added `acedia-homepage-original-colors-restore.css`, loaded after the later brand-system stylesheet so these homepage-only overrides take precedence.

## Verification
- Static source audit: 198 checks passed.
- Role-workflow source audit: 67 checks passed.
- This is a CSS-only homepage correction. No live browser screenshot or production deployment has been performed from this package.
