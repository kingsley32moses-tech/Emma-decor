# Acedia Round 33 — Exam result integrity

## Changes

- Exam result inputs now reject blank strings, booleans, nulls, objects, malformed numeric values, invalid student/exam identifiers, empty subjects, and scores outside the allowed range. Numeric strings from the existing HTML number inputs remain supported.
- Results can only be entered or edited while an examination is in `draft` status. Published or completed examinations return a clear conflict response instead of silently changing already released results.
- The examination row is locked inside the same database transaction as the result write. This prevents a concurrent publish action from racing with a result edit.
- Teacher class assignment checks and student school membership checks are performed inside the transaction before saving.
- No schema migration or existing-record rewrite is required.

## Verification

- Source audit and role-workflow source audit include regression checks for draft-only result edits, strict input validation, and transaction/row-lock protection.
- Backend JavaScript syntax, frontend JSX parsing, and ZIP integrity are checked for this round.
- Live PostgreSQL concurrency tests and authenticated browser workflows have not been run; source checks do not substitute for those tests.
