# Acedia Round 31 — Assignment resubmission and grade integrity

## Changes
- Resubmitting an assignment now replaces the current answer and resets the current score and teacher feedback. A previous mark can no longer remain attached to changed work.
- Each attempt continues to be written to `submission_attempt_history` inside the same database transaction.
- The student interface labels the action **Resubmit answer**, disables submission when the updated answer is empty, and explains that the previous mark is cleared pending a new review.
- Existing attempt history is preserved. No destructive migration or deployment was performed.

## Verification
Source audit, JavaScript syntax checks, frontend JSX parsing, and ZIP integrity checks are performed for this round. These are source-level checks; live database and browser workflows remain necessary before release.
