# Acedia — Round 39: Student Admissions Validation

## Implemented
- Admission registration now validates and bounds student name, email, temporary password and admission number before opening a database transaction.
- Password validation includes the 72-byte bcrypt limit to avoid silent truncation.
- Optional class IDs must be safe integers and belong to the signed-in school.
- Optional admission dates must be real calendar dates in YYYY-MM-DD format.
- Previous-school values must be text and are trimmed and length-limited.
- Admission status updates reject malformed, unsafe and non-positive record IDs before querying.
- Student creation and admission-record creation remain in one transaction; failures roll back the account creation.

## Compatibility and safety
- No database migration is required.
- Existing admission records are not modified.
- Admission number uniqueness remains enforced by the existing school-scoped database constraint.
- This is server-side validation hardening; it does not represent a live database or browser integration test.
