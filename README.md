# Emma's Decor MW — Render + Supabase deployment

This project keeps the existing React/Vite frontend and Express API on Render and uses Supabase PostgreSQL for persistent application data. The backend continues using the `pg` PostgreSQL driver and the existing `emma_app_state` JSONB record, so the current application data shape and login/permission logic are preserved.

## 1. Create the Supabase database

1. Create a Supabase project and wait until its database is ready.
2. In the Supabase dashboard, open **Connect**.
3. For a backend hosted on Render, choose the **Session pooler** connection method if your Render service needs IPv4 compatibility. Copy the complete PostgreSQL connection string. Do not use the browser/client `anon` key as a database password.
4. Keep the database password private. If it contains URL-reserved characters, use the URL-encoded password shown by Supabase or URL-encode it before placing it in a connection URI.

The server creates `emma_app_state` automatically on first startup. The matching SQL is also in `server/schema.sql` if you prefer to create it manually in the Supabase SQL Editor.

## 2. Configure Render

This repository's `render.yaml` creates only the Render web service; it no longer provisions a Render PostgreSQL database.

In the Render web service, open **Environment** and set:

- `NODE_ENV` = `production`
- `DATABASE_URL` = the complete Supabase **Session pooler** connection string
- `ADMIN_EMAIL` = the business owner's sign-in email
- `ADMIN_PASSWORD` = a unique secret of at least 16 characters
- `ADMIN_NAME` = `Business Owner` (optional)
- `PG_POOL_SIZE` = `5` (optional)

Save and redeploy. Do not put the connection string or admin password in GitHub, source files, screenshots, or chat. The backend uses TLS for production database connections. The `/api/health` endpoint checks the PostgreSQL connection and should return `ok: true` with `storage: postgresql-jsonb`.

## 3. Preserve and migrate existing records

Do not delete the old Render database. If it is still accessible, migrate its state before allowing the new service to initialize an empty Supabase state row.

Run the migration from a trusted local terminal with Node.js 20+ and dependencies installed:

```bash
SOURCE_DATABASE_URL='OLD_RENDER_POSTGRES_URL' DATABASE_URL='NEW_SUPABASE_SESSION_POOLER_URL' npm run migrate:postgres-to-supabase
```

The script copies the existing `primary` JSONB payload and refuses to overwrite a Supabase state row that already contains records. If the old Render database is suspended or inaccessible, do not assume the data has migrated; recover/export it from Render first. Keep the source unchanged until the new deployment and record counts have been checked.

If the old source database cannot be accessed but you have a previous `server/data/store.json` backup, use the existing `npm run migrate:json-to-postgres` script with `DATABASE_URL` set to Supabase instead.

## 4. Local development

1. Install Node.js 20 or newer.
2. Run `npm install`.
3. Copy `.env.example` to `.env` and configure local values.
4. Run `npm run server` for the API and `npm run dev` for Vite in separate terminals.

Production refuses to start without `DATABASE_URL`; local development can use the JSON fallback.

## Data model and operational boundaries

- Current records are stored in one PostgreSQL JSONB row (`emma_app_state`) to preserve the current application data model. This is not yet a normalized relational schema.
- Keep the service to one running instance. Application records still use a single JSONB whole-state row, so multi-instance concurrent writes are not safe. Login sessions are now persisted in the `emma_sessions` PostgreSQL table and survive ordinary Render restarts.
- Supabase is the production source of truth after migration. Do not run the old Render database and Supabase as competing live write targets.
- Back up the Supabase database and restrict access to database credentials.
- The health check confirms database connectivity, not every business workflow.

## Connected functionality and current boundaries

The API supports customer registration/login, customer profile updates, authenticated customer event drafts, event enquiry intake, customer event ownership/listing, event status review, catalogue and inventory API foundations, quote creation, event messages, team member creation and a health endpoint. Only the event enquiry/account/review path is substantially connected to the visible UI. Other admin sections still contain explanatory or preview content. Inventory checks do not reserve stock; availability is advisory; no payment gateway, email/SMS/WhatsApp delivery, quote acceptance, automated reservation, or full operational notification workflow is implemented.

The public website now includes expanded services, occasion, portfolio-inspiration and planning-process sections. Customer registration is exposed directly in desktop navigation and the mobile menu; signed-in customers can save drafts and update their profile through the API. Guest drafts remain local to the browser. The customer account flow does not yet include email verification, password reset or profile photo upload. Production bearer-token sessions are stored as SHA-256 hashes in PostgreSQL, expire after 30 days by default (configurable with `SESSION_TTL_DAYS`, maximum 90), and survive ordinary backend restarts. Local development continues to use in-memory sessions. Messaging and notifications still include demo/local-only behaviours. Treat this as a deployable pilot foundation, not a fully completed event-management SaaS. Replace sample catalogue entries, prices and photography with business-approved material before public launch. Test customer/admin workflows on desktop and Android after deployment.

### Render database connection diagnostics

At startup, the API prints only the parsed database protocol, hostname, port, and database name. It never prints the database username or password. If the log reports an unexpected hostname (for example `base`), Render is supplying a different `DATABASE_URL` from the intended Supabase Session Pooler URI. Check the service's Environment page and any environment groups or Blueprint overrides. The URL must be the complete PostgreSQL URI copied from Supabase **Connect → Session pooler**. Do not paste credentials into logs or support chats.

The `render.yaml` build/start commands apply when the service is created or synchronized from the Blueprint. If the Render dashboard has manually configured build or start commands, those dashboard settings can take precedence. The `yarn` versus `npm` command shown in logs is not itself the cause of a PostgreSQL hostname resolution error.



### v14 account reliability update

- The configured `ADMIN_EMAIL` is now reconciled against the existing user record at startup. If that email already belongs to a customer or incomplete staff account, that same record is promoted to the business-owner role with full permissions rather than silently skipped or creating a duplicate. The configured `ADMIN_PASSWORD` is applied if it differs; any existing sessions for that account are revoked when owner access or credentials change. Existing customer/event records are not deleted.
- Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in Render. In production the owner password must contain at least 16 characters. `ADMIN_NAME` is optional; when omitted, an existing owner's name is preserved.
- Production login sessions are stored in a new `emma_sessions` table as SHA-256 token hashes, with an expiry index and automatic expired-session cleanup at startup. No existing application-state records are migrated or rewritten for this addition. Sessions last 30 days by default; set `SESSION_TTL_DAYS` between 1 and 90 if a different lifetime is required.
- The API continues using the existing bearer-token frontend contract. The frontend does not need to be replaced, and existing customer accounts can continue signing in.
- Render's forwarded client IP is trusted when the `RENDER` environment marker is present, so authentication rate limits can distinguish client addresses behind Render's proxy.
- This does not yet solve multi-instance concurrent writes to the single JSONB application-state row, add password reset/email verification, or change the existing visual design. Keep one Render instance until the application data model is migrated safely.

Before deploying, verify `ADMIN_EMAIL` and `ADMIN_PASSWORD` are configured in Render. If `ADMIN_EMAIL` matches an existing customer account, that account will become the business-owner account on startup; it will not be duplicated. No manual SQL migration is required because the backend creates the new session table automatically.

After the first V14 deployment, users who were signed in before the update may need to sign in once again: V13 sessions existed only in server memory and cannot be carried into the new persistent session table. The existing user accounts and event records remain intact. The business owner should sign in with the configured `ADMIN_EMAIL` and `ADMIN_PASSWORD`.

## v11 platform update

The v11 update builds on the existing Emma's Decor MW React/Express project and keeps the forest-green, warm-ivory and champagne-gold identity. It does not replace the project or reset the JSONB application data model.

### Connected customer and business workflows

- Customer registration and sign-in remain public self-service flows; public registration always creates a `customer` role. Business-owner access is bootstrapped separately with `ADMIN_EMAIL` and `ADMIN_PASSWORD`.
- Authenticated customers can create and review their own event requests and drafts, update their profile, exchange event-linked messages, and review proposals sent by the business.
- Business owners can review event requests, update their workflow status, create and send itemised proposals, maintain basic inventory records, and create staff accounts with explicit permissions.
- Customer quote responses (`Accepted` or `Declined`) are recorded against the proposal. This is not an electronic contract or payment.
- Notifications created for a customer account can be loaded and marked read from that account.
- The mobile navigation is now a full-screen drawer; the portfolio uses a balanced six-tile layout and image fallbacks are provided for the key event photographs.

### Important production boundaries

This is an expanded operational platform foundation, not a complete automated booking/payment system. The following still need separate implementation and business configuration before being advertised as available:

- Payment collection, deposits, refunds, invoices and receipts.
- Automated email, SMS or WhatsApp delivery.
- Password reset, email verification and forced first-login password change for staff.
- Real-time message delivery/push notifications (messages are persisted and load when the conversation is opened/refreshed).
- Inventory reservations, stock movements, rental returns and date-conflict prevention. The current inventory feature records on-hand quantities only.
- Multi-line quote editor, PDF quote/invoice generation, signatures and payment terms enforcement. The current quote builder creates one priced line at a time.
- Actual completed-work portfolio photography, approved service descriptions and verified prices. Current image references and catalogue prices remain illustrative and should be replaced with business-approved material.

### v11 verification

- `node --check server/index.js` passes.
- The React JSX source was parsed/transpiled with the installed TypeScript JSX parser without syntax diagnostics.
- A full Vite production build could not be run in the preparation environment because npm registry DNS/network access was unavailable (`EAI_AGAIN`). Run `npm install` and `npm run build` in Render or a network-connected local environment before deploying.
- After deployment, test customer registration, login, event submission, account-linked messages, quote delivery/response, staff permissions and inventory creation against the live Supabase-backed service.


## v12 customer journey and design update

The customer event journey is now deliberately separated into three steps: (1) choose an occasion, (2) browse and shortlist styling elements, and (3) complete the event brief and submit it. The public “Begin planning” action opens a dedicated customer registration page for guests; after successful registration the customer enters the occasion-selection step. Existing customers can sign in on the same dedicated page. Event submissions require an authenticated customer account and are stored against that customer, so the request appears in their My events area and can receive status updates.

The customer-facing workflow is: submit an event request → business reviews it → business prepares and sends a proposal → customer accepts or declines the proposal → business confirms the event after final arrangements are agreed. The customer can use My events and Refresh status to see the latest event status; account notifications are refreshed when the customer opens the relevant areas. A submitted enquiry or accepted quote does not itself reserve a date.

The v12 update also adds a dedicated responsive registration/sign-in screen, sharper editorial styling, improved occasion cards, separate styling catalogue stage, clearer optional/required fields, and more explicit event progress guidance.

Before deployment, run `npm install` and `npm run build` in the project directory, then deploy the same project root to Render. Keep the existing Supabase `DATABASE_URL`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD` environment variables. No schema migration is introduced by this frontend and request-flow update.


## v13 customer experience update

The v13 update makes the public planning journey celebration-led: visitors can begin choosing an occasion and styling before creating an account. A customer account is requested when they are ready to submit the completed event brief, so registration does not interrupt initial exploration. The registration form includes password visibility, confirmation and inline error feedback. The forest-green, ivory and champagne identity is retained with restrained warm accents. See `CHANGELOG-v13.md` for details.
