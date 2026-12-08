# Emma's Decor MW — Render deployment package

This repository is configured as a single Render web service: Render builds the React/Vite frontend, then the Express server serves the compiled frontend and `/api/*` endpoints from the same origin. PostgreSQL is provisioned through the included `render.yaml` blueprint.

## Deploy to Render

1. Push the contents of this folder to a GitHub repository.
2. In Render, choose **New → Blueprint**, connect that repository and select `render.yaml`.
3. Review the Blueprint resources. It creates one Node web service and one managed PostgreSQL database. The selected Render plans may incur charges; review the current pricing before confirming.
4. When prompted, enter `ADMIN_EMAIL`. Render generates `ADMIN_PASSWORD`; after the service is created, open the web service's **Environment** page and copy the generated password into a password manager. Do not put it in source control or send it in chat.
5. Wait for the first deploy to finish. The service health check is `https://YOUR-SERVICE.onrender.com/api/health`; it should return `ok: true` and `storage: postgresql-jsonb`.
6. Open the service URL, sign in using `ADMIN_EMAIL` and the generated `ADMIN_PASSWORD`, and change/rotate the bootstrap password through a secure operational process before inviting real customers. The current app does not yet provide a self-service owner password-change screen.

## Render settings if creating the service manually

- Runtime: Node
- Build command: `npm install && npm run build`
- Start command: `npm start`
- Health check path: `/api/health`
- Required environment variables: `NODE_ENV=production`, `DATABASE_URL` (Render PostgreSQL internal connection string), `ADMIN_EMAIL`, `ADMIN_PASSWORD` (at least 16 characters), `ADMIN_NAME` (optional), `PG_POOL_SIZE=5` (optional).
- `PORT` is supplied automatically by Render. Do not hard-code it.
- The frontend uses same-origin `/api` requests, so a separate `VITE_API_URL` is not needed for this single-service deployment.

## Local development

1. Install Node.js 20 or newer.
2. Run `npm install`.
3. Copy `.env.example` to `.env` and set local development values. Local mode can use the JSON fallback; production mode refuses to start without PostgreSQL.
4. Run `npm run server` for the API and `npm run dev` for Vite in separate terminals.

## Data and operational notes

- PostgreSQL is required in production. The service refuses to start without `DATABASE_URL`.
- Existing application collections are currently persisted as one PostgreSQL JSONB state row (`emma_app_state`), preserving the existing app data shape. This is durable database storage but is not yet a normalized relational schema. Keep this service to one running instance; simultaneous multi-instance writes can overwrite one another.
- Sessions and rate-limit counters are currently in server memory. A server restart invalidates active sign-ins; multiple instances are not supported safely until sessions and rate limiting move to shared persistent storage.
- Render's filesystem is ephemeral. The production app does not rely on local JSON files; PostgreSQL is the source of truth.
- Back up the database and restrict database credentials. Do not commit `.env`, database URLs, or owner passwords.
- The health check tests PostgreSQL connectivity, not every feature in the website.

## Connected functionality and current boundaries

The API supports customer registration/login, event enquiry intake, customer event ownership/listing, event status review, catalogue and inventory API foundations, quote creation, event messages, team member creation and a health endpoint. Only the event enquiry/account/review path is substantially connected to the visible UI. Other admin sections still contain explanatory or preview content. Inventory checks do not reserve stock; availability is advisory; no payment gateway, email/SMS/WhatsApp delivery, quote acceptance, automated reservation, or full operational notification workflow is implemented.

The current frontend still has local-only draft/profile/demo notification behaviours. Treat this as a deployable pilot foundation, not a fully completed event-management SaaS. Replace sample catalogue entries, prices and photography with business-approved material before public launch. Run customer/admin workflow tests on desktop and Android after deployment.
