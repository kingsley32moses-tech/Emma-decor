# Acedia role-based navigation and school billing correction — 2026-12-08

## Verified source findings

- The school subscription middleware was applied to every school-linked role. It returned the same 402 response for administrators, teachers, students and parents.
- The workspace refresh handler sent every role to the `Subscription` route when it saw the subscription error. The subscription checkout itself was administrator-only, but the routing created a confusing paywall for non-admin users.
- The sidebar already had role-based item filtering, but its section headings were generic and did not clearly communicate the current role's workspace.
- The independent-teacher subscription lifecycle is not implemented in this codebase. Existing independent registration supports student and parent accounts only. The business-model notes explicitly state that a teacher price and payment policy must be defined before enabling independent teacher checkout.

## Changes in this update

- The backend now returns the explicit `SCHOOL_SUBSCRIPTION_REQUIRED` code and states that only the school administrator arranges the school payment.
- The client retains the school subscription checkout route for school administrators only. Students, teachers and parents remain on their workspace and receive a clear message that they are not individually billed and must contact their school administrator.
- API errors now retain their server error code in the client so billing and other expected conditions can be handled deliberately.
- Sidebar section headings now describe the current role's workspace (student learning, teacher teaching tools, parent/family tools, or school administration).
- Subscription content explains that one school plan covers school administrators, affiliated teachers, students and parents. The mobile payment layout has been tightened without changing the payment provider flow.
- Existing crash-resilience changes from the previous fix package are preserved.

## Not implemented / requires a business decision

Independent teacher checkout is not enabled. The source does not contain a confirmed independent-teacher monthly price or a separate teacher payment lifecycle. Do not reuse the school plan amount for an individual teacher. Before enabling this route, define the teacher price and whether it uses the existing TelcoMW channels, then implement and test a distinct teacher subscription record and verification lifecycle.

## Safety and data preservation

No database records are deleted or rewritten by this update. The existing school subscription amount, payment records, provider credentials and database relationships are preserved. No live deployment, GitHub push or Render change was performed.

## Tests

- Source audit: 204 static checks.
- Role workflow audit: 67 static checks.
- Regression tests: 16 tests, including new non-admin billing and role-navigation checks.
- Server JavaScript syntax checks: passed.
- Production build and browser/database integration tests: not run because dependencies could not be installed in the available environment (the archive has no package lock; `npm ci` cannot run without one, and `npm install` timed out).
