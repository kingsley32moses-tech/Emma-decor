# Acedia Round 32 — Quiz answer validation

## Change

The student quiz-attempt endpoint now validates each submitted answer as an integer option index within that question's available options. It no longer relies on JavaScript numeric coercion when scoring untrusted values. This prevents values such as `null`, booleans, malformed strings, negative indexes, or indexes beyond the available options from being silently treated as answers.

The existing student interface already submits numeric option indexes, so normal quiz-taking remains compatible. Quiz answer keys remain hidden from student responses; staff responses retain the correct-answer data. No database migration or existing-record rewrite is required.

## Verification

- Source audit includes checks for answer-index validation and answer-key privacy.
- Role-workflow audit includes checks for validation and non-coercive scoring.
- JavaScript syntax and archive integrity are checked in this round.
- Live database/API/browser quiz attempts are not claimed as tested.
