# Attendance integrity — Round 36

## Changes
- Hardened attendance writes against unsafe, fractional, scientific-notation and malformed student identifiers.
- Validates the calendar date and supported status before writing.
- Rejects non-text notes; trims and caps accepted notes at 500 characters.
- Resolves the student once within the authenticated school and uses that verified class for the teacher assignment check.
- Retains the existing unique school/student/date upsert, so a student's attendance remains one record per day and can be corrected by authorized staff.

## Verification
Static source audits, JavaScript syntax checks, JSX parsing and ZIP integrity are run for this round. These do not replace live PostgreSQL/API/browser testing. No production deployment or payment configuration is performed.
