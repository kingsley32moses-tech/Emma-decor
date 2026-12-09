# V16 — Deployment consistency and runtime pinning

- Confirmed this source is a standalone Emma's Decor React/Vite application, not an Acedia workspace.
- Declared npm as the package manager to avoid ambiguous package-manager auto-detection.
- Constrained Node to the supported Node 20/22 range rather than allowing an untested newer major runtime.
- Pinned the project runtime to Node 22.16.0 through `.node-version`.
- Kept Vite in production dependencies so it remains available during Render build environments that omit development dependencies.
- Kept the root Render build command as `npm install && npm run build`; the app does not use an npm workspace.
- No application routes, authentication logic, database schema, or customer records were changed.

## Verification

- `node --check server/index.js` passed.
- `package.json` parses as valid JSON.
- Source audit found no Acedia references or workspace declarations.
- A full Vite production build could not be completed in the preparation environment because `npm install` timed out; it must be confirmed after dependencies install in Render.
