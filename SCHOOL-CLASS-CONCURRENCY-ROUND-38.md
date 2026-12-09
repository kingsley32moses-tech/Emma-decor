# Round 38 — School class creation concurrency

- Made class creation transactional and serialized duplicate-name checks with a school-scoped PostgreSQL transaction advisory lock.
- Prevents concurrent administrator requests from both passing the case-insensitive duplicate check and inserting duplicate class names.
- Preserves existing classes and records; no migration or destructive data operation is required.
- Ensures the database client is released on success, duplicate rejection, and error paths.
- Added static regression checks for serialization and connection cleanup.

Verification is limited to source audits and syntax checks; no live PostgreSQL concurrency test or browser test was run.
