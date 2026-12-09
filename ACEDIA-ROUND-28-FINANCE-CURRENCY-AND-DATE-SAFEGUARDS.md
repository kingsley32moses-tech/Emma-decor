# Acedia Round 28 — Finance currency and date safeguards

## Changes
- School fee records now validate three-letter currency codes and optional due dates before inserting.
- Expense records now validate and normalize three-letter currency codes.
- Fee-plan and expense forms expose a currency-code field (default MWK) and accept decimal amounts.
- No database migration was needed; existing rows are preserved.

## Verification
Static source audit and syntax checks are run for this round. A live PostgreSQL transaction test and browser-based role workflow test have not been run.
