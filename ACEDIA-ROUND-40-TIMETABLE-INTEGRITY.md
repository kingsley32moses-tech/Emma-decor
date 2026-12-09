# Acedia Round 40 — Timetable integrity

## Implemented
- Strictly validates class and teacher identifiers, subject text, weekday, start/end times, and optional room text.
- Uses a school-scoped PostgreSQL advisory transaction lock around schedule validation and insertion. This serializes competing timetable writes for the same school.
- Rejects time overlaps for the same class and for the same teacher, including overlaps caused by concurrent requests. Back-to-back lessons remain valid because the overlap comparison is strict (`existing.start < requested.end` and `existing.end > requested.start`).
- Confirms the class and optional teacher belong to the authenticated school inside the transaction.
- Rolls back rejected/failed writes and always releases the database client.

## Verification
- Source audit: 185 checks passed.
- Role-workflow audit: 44 checks passed.
- JavaScript syntax checks: passed.
- Frontend JSX parse: pending result in the build log for this round.
- ZIP integrity: verified when packaged.
- Not tested: live PostgreSQL overlap/concurrency behavior, authenticated browser workflows, production build, or deployment.

No database migration was added. No production deployment or payment configuration was performed.
