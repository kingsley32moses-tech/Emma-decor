# Emma's Decor MW — Design direction

## The target

**Contemporary premium editorial**: the visual freshness of a modern digital product, with the restraint, clarity and confidence of a professional event-design studio. The experience should feel warm and distinctive, never childish, generic-corporate or dated.

## Existing brand foundation to preserve

- Deep forest green for the primary brand anchor and important actions.
- Warm ivory and soft off-white for the main canvas and breathing room.
- Champagne / muted gold for small, deliberate highlights.
- Blush or terracotta only as a restrained supporting accent, never a competing primary colour.
- Playfair Display for expressive editorial headings; DM Sans for navigation, forms, controls and dense information.

## Visual rules

1. **Hierarchy before decoration.** Every screen needs one clear primary heading, a concise explanation and an obvious next action. Secondary actions must look secondary.
2. **Use whitespace deliberately.** Keep consistent page gutters, section spacing and component gaps. Do not fill empty areas with decorative blobs or extra cards.
3. **Use real imagery as the emotional layer.** Prefer approved Emma's Decor work and high-quality event photography. Images should have a clear crop and consistent treatment. Do not use illustrations as a substitute for the portfolio.
4. **Keep surfaces quiet.** Use subtle borders and restrained shadows. Avoid glowing cards, excessive glassmorphism, gradients on every section, and oversized pill-shaped controls.
5. **Use consistent geometry.** Choose a small radius scale and apply it consistently. Avoid mixing sharp, pill and highly rounded corners without a reason.
6. **Keep motion purposeful.** Short transitions and clear feedback are useful; continuous motion, parallax and decorative animation are not. Respect reduced-motion preferences.
7. **Design responsive layouts, not squeezed desktop pages.** Mobile navigation, cards, forms, tables and account flows must be intentionally rearranged for narrow screens.
8. **Make the application feel as polished as the marketing site.** Customer workspaces should be calm and supportive. Admin tools should be information-dense enough to work efficiently, but never look like a wall of unrelated cards.

## Avoid these two extremes

- **Too playful:** bright multi-colour gradients, cartoon illustrations, oversized bubbly type, excessive rounding, decorative floating shapes, emoji-heavy controls and constant animation.
- **Too corporate / dated:** tiny typography, dense boxed tables everywhere, generic blue-grey palettes, heavy drop shadows, skeuomorphic controls, rigid layouts and unexplained abbreviations.

## Screen-specific character

- **Public homepage:** editorial, photographic, welcoming and confident. Lead with the quality of the work and make planning easy to begin.
- **Customer planning space:** personal, reassuring and guided. Make event status, next steps, proposals and messages easy to understand.
- **Business workspace:** precise, calm and operational. Prioritise queues, dates, customer requests and actions over decorative statistics.

## Acceptance checklist for future UI changes

- Can a first-time visitor identify what the business offers and how to begin within a few seconds?
- Is there one clear primary action per section?
- Are headings expressive while body text remains easy to read?
- Do colour, spacing, radius, borders and shadows follow the same system?
- Does the layout still feel intentional on a small Android screen?
- Have decorative elements been removed if they do not improve understanding or brand character?
- Does every visible control actually work and provide feedback?
- Does the result feel premium and contemporary without copying a generic template?

## V15 implementation standard

The V15 visual system is implemented in `src/design-system.css`, imported after `src/style.css`. Keep this separation: use the original stylesheet for legacy component structure and the design-system stylesheet for shared visual tokens and cross-site presentation. Avoid appending one-off overrides to the end of `style.css`.

### Design tokens
- Forest: `--forest-950` through `--forest-700` for brand, navigation and primary actions.
- Warm canvas: `--ivory-50` through `--ivory-200` for marketing and form surfaces.
- Neutral ink: `--ink-950` through `--ink-400` for readable hierarchy.
- Champagne for quiet premium details; terracotta for small energetic highlights and emphasis.
- Shared radius and shadow tokens should be used consistently; do not introduce arbitrary pill cards or heavy shadows.

### Whole-site consistency
New or revised screens must inherit the same button, field, panel, status, focus, spacing and responsive rules. Public pages can be more expressive; customer screens should be supportive; business screens should be operational. They must still feel like one brand.
