# Acedia Round 22 — Brand, Discover and navigation correction

## Why this round exists
Round 21 was not a verified improvement and should not be used as the project base. This round is based on the Round 20 source archive, so the Round 21 navigation overrides are not carried forward.

## Changes made
- Replaced the stacked blue/grey presentation layer with a restrained forest-green, warm-neutral brand palette across the public homepage and authenticated workspaces.
- Reworked homepage surface colours, typography hierarchy, accent treatments, cards, and primary/secondary action contrast.
- Reworked Discover presentation into a community-first layout: posts appear first, followed by people, groups, teachers, resources and schools; the all-results view shows up to five posts and four results per other section.
- Improved Discover mobile layout and search/category controls so they use available width without a crowded horizontal chip rail.
- Rebuilt mobile sidebar layering: opaque surface, no backdrop blur, explicit z-index order, pointer/touch handling, and hidden/visible drawer states. The scrim no longer applies blur.
- Elevated the Academic Workspace and rankings styling so the ranking section has a stronger visual hierarchy.
- Kept existing routes, role permissions, API contracts, data schema and existing feature components unchanged.

## Verification performed
- `npm run audit`: passed all 148 static source checks.
- `node --check server/src/index.js`: passed.
- `node --check server/src/db.js`: passed.
- Round 22 stylesheet brace balance: 188 opening and 188 closing braces.
- Confirmed Round 22 stylesheet import, Discover section order, five-post feed limit, and absence of Round 21 stylesheet references.
- ZIP integrity checked after packaging.

## Important limitations — not a launch certification
This round changes the visual system and corrects the Discover presentation order. It does not yet implement missing social-network workflows. The current source does not provide a complete post reaction/comment thread system or a full member profile/discovery experience. These must be implemented and tested before claiming the social community promise is complete.

The academic ranking calculations and school/class ranking views already exist in Academic Workspace; this round improves their presentation but does not independently validate the correctness of live school data or assessment calculations.

No browser/device test, production frontend build, PostgreSQL integration test, payment-provider test, end-to-end role workflow, security penetration test, backup/restore test or Render deployment was performed. The environment has no installed workspace dependencies, so this is not a production build verification.

Do not treat this archive as proof that Acedia is production-ready. Keep Round 20 as a rollback point and test this build in a staging deployment before replacing the live site.
