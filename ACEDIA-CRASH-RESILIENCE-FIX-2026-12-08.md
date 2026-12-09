# Acedia crash-resilience update — 2026-12-08

## What was changed

- The React error boundary now preserves and displays the exception name/message and React component stack in a locally visible, expandable diagnostic panel. It provides a subtree retry as well as a full reload. Diagnostics are written only to the browser console/UI; no third-party telemetry or account data upload was added.
- Session bootstrap now validates the `/auth/me` identity response before continuing and normalizes expected collection/object responses before storing them in React state. This prevents malformed or unexpectedly-shaped API payloads from becoming invalid state that later breaks `.map()` / `.filter()` rendering paths in the initial workspace.
- Successful API responses that are not valid JSON now fail with an explicit request-specific error rather than silently becoming `{}` and propagating as apparently successful data.
- The service-worker static cache was advanced from `acedia-static-v3` to `acedia-static-v4`; activation removes the previous Acedia cache so an older cached application bundle is not mixed with the new deployment.
- Regression tests were added for the above behaviours. The source audit now accepts the current numeric cache version instead of hard-coding v3.

## Root-cause status

The uploaded source code does not contain the browser's actual exception or component stack from the reported production crash. The screenshot only confirms that a React render error reached the boundary. Therefore the exact crashing component and production data value cannot be conclusively identified from this ZIP alone. The update addresses verified resilience gaps in the session bootstrap, response parsing, diagnostics and stale-cache invalidation, but it must not be represented as proof that the specific live crash has been reproduced or conclusively isolated.

After deploying this build, if the page still fails, open **Technical diagnostic details** on the fallback screen and use the displayed exception and component stack to identify the precise failing component. Do not share access tokens, passwords, or private student records when sharing diagnostics.

## Verification

- `node --test scripts/regression-bugs.test.mjs`: 14/14 passed.
- `node scripts/source-audit.mjs`: run separately; see delivery summary.
- `node scripts/role-workflow-audit.mjs`: run separately; see delivery summary.
- `node --check` on server JavaScript and preflight script: syntax checks only.
- Production Vite build and browser/role integration tests were not run because dependency installation did not complete in the available environment.
- No database, user records, account data, or live Render deployment were modified.
