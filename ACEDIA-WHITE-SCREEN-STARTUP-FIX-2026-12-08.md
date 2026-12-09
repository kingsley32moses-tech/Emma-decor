# Acedia startup white-screen investigation and fix — 2026-12-08

## Findings
The existing service worker used a fixed `acedia-shell-v2` cache namespace and cached JavaScript/CSS with cache-first behaviour. Navigation failures fell back to the cached root document (`/`) even when the requested URL was a deep link. This allowed stale application bundles/documents to be combined after deployments and could make startup failures appear as a blank page. The HTML entry point also had an empty `#root`, so a module-load failure left a completely white screen with no user-facing explanation.

This is a concrete, reproducible deployment/startup risk found in the supplied source. Without browser console/network logs from the live Render instance, it cannot be claimed as the sole proven cause of the user's specific incident.

## Changes
- Replaced the old service-worker cache with versioned `acedia-static-v3`; activation removes older Acedia caches.
- Navigation requests now go to the network with cache bypass. A failed navigation displays a clear retry page rather than returning a cached homepage for an arbitrary route.
- Static assets use network-first refresh and only use their cached copy if the network is unavailable.
- Express serves `index.html`, the service worker and manifest with no-store/no-cache headers; Vite fingerprinted assets receive immutable caching.
- Added an initial HTML loading state and module-load failure message so failed JS loading no longer presents as an unexplained blank screen.
- Added a React error boundary to show a recovery action when a component crashes during render.

## Verification
- Source audit: 204 checks passed.
- Role-workflow static audit: 67 checks passed.
- Regression suite: 7 tests passed.
- Production build not run: dependency installation timed out and Vite is unavailable in this environment.
- Live browser / Render verification not run.
