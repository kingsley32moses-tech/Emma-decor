# Acedia Round 44 — Finance relationship integrity

- Finance ledger results now require the linked account to be a student in the same school as the fee record.
- Class names are joined only through the same school.
- Nested instalment and payment histories are explicitly constrained to the fee record's school, preventing mismatched-school rows from appearing if legacy or malformed relational data exists.
- No schema migration, payment-provider configuration or production-data changes.
- Static source audits and syntax checks do not replace live PostgreSQL/browser integration tests.
