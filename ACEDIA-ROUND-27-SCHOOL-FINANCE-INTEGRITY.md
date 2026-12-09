# Acedia Round 27 — school finance integrity

## Changes
- Fee-plan creation now rejects invalid calendar dates instead of allowing a database date-cast error.
- Currency codes are trimmed, normalized to uppercase, and validated as three-letter codes.
- Fee-plan amounts are checked against the database NUMERIC(12,2) upper bound before insertion.
- Applying a fee plan now considers currency when detecting an existing matching fee record. This prevents a record in one currency from incorrectly suppressing a fee in another currency.
- Existing records are not modified or deleted; the changes affect new fee-plan validation and future fee-plan applications.

## Verification
Static source checks cover each new validation and the currency-aware duplicate guard. JavaScript syntax checks and the full source audit are run for this round. No live school database or account transaction was available, so production finance workflows remain unverified.
