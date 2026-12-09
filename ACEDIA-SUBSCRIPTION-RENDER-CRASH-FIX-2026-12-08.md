# Acedia subscription render crash fix — 8 December 2026

## Reported browser error
`ReferenceError: subscriptionChannel is not defined`

## Root cause
The subscription checkout JSX is rendered by `FeatureWorkspace`, but its React state (`subscriptionChannel`, phone, busy, message and error state) had been declared inside the parent `App` component. React component functions do not inherit another component's local variables, so the checkout threw a ReferenceError when the subscription page rendered.

## Fix
- Moved the five subscription-checkout state values into `FeatureWorkspace`, the component that renders and updates them.
- Removed the unused copies from `App`.
- Advanced the service-worker static cache from `acedia-static-v4` to `acedia-static-v5`, so a deployed update retires old cached static assets.
- Added a regression test that asserts the checkout state is declared in the component that consumes it.

## Verification
- Source audit: 204 checks passed.
- Role workflow audit: 67 checks passed.
- Regression tests: 19/19 passed.
- Production build: not completed; Vite is not installed in this environment (`vite: not found`).
- Deployment preflight: not passed because this environment has no `DATABASE_URL` or `JWT_SECRET` configured.
- Live Render/browser/account testing: not performed.

## Deployment boundary
No Render deployment, GitHub push, database mutation, account change, or secret change was performed. The fix must be deployed before it changes the live site.
