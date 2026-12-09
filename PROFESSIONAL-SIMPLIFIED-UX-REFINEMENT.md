# Professional, simpler interface refinement

## Problems addressed from the supplied mobile screenshots
- The Discover page presented seven equal-weight category tiles, which made the first step feel busy.
- School Profile displayed every optional information field in one long form.
- Finance displayed two large data-entry forms immediately, followed by dense records and tables.
- Forms, cards and controls used inconsistent spacing, borders and visual emphasis across sections.
- Narrow mobile screens needed more deliberate form stacking and safer table overflow behaviour.

## Changes
- Discover now starts with four primary categories: Everything, Friends & students, Posts and Schools. Remaining categories are available through an explicit More categories control.
- School Profile keeps essential contact and identity fields visible while placing optional public-facing details in a collapsed Additional school information section.
- Finance fee-plan and expense forms are collapsed until the user chooses the action. Their summaries explain what each action does.
- Finance records have clearer section headings and explanatory copy.
- Added a shared visual refinement for consistent typography, restrained surfaces, field spacing, button shapes and mobile form behaviour.
- Preserved existing data fields, routes, API calls, role permissions and core features.

## Verification
- Main JSX transpilation completed without diagnostics.
- Server JavaScript syntax check passed.
- CSS brace balance is valid.
- A full production build and browser/device testing still need to be run in an environment with the project dependencies installed.
