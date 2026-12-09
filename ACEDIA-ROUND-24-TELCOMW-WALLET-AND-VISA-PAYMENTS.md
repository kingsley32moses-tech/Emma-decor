# Acedia Round 24 — TelcoMW wallet and Visa payment groundwork

## Included
- School administrators can start TelcoMW subscription payment requests from the Subscription page.
- Mobile Money uses TelcoMW's `wallet` channel and subscriber phone number. TelcoMW selects Airtel Money or TNM Mpamba from the number.
- Visa uses TelcoMW's `card` channel. The app only redirects to a hosted checkout URL if TelcoMW returns one; it never collects or stores card numbers.
- Payment intents are stored separately from verified receipts. A subscription is activated for 30 days only after the backend re-queries TelcoMW and confirms `feedback.payment_status = PD`.
- IPN callbacks are treated as hints, not proof. Duplicate callbacks are safe because the payment intent is locked and marked paid once.
- A school administrator can manually check a pending payment status, including delayed Visa settlement.
- Existing school subscription records and manual platform-owner payment controls are preserved.

## Render environment configuration
Set these as private service environment variables (never in client code or a committed `.env` file):
- `TELCOMW_API_KEY`: API key from the TelcoMW Payments dashboard.
- `PUBLIC_API_URL`: public HTTPS base URL of the Acedia API service, e.g. `https://your-acedia-service.onrender.com`.
- `TELCOMW_IPN_URL`: full public HTTPS callback URL, e.g. `https://your-acedia-service.onrender.com/api/payments/telcomw/ipn`. TelcoMW documents a maximum length of 100 characters for this URL.
- `TELCOMW_API_BASE` is optional; defaults to `https://oneclient.telcomw.com`.

The API key must be supplied privately by the Acedia operator in Render. Do not paste it into chat, frontend source, or this ZIP.

## Provider constraints and remaining provider-side checks
- TelcoMW documents amounts in MWK, minimum MWK 50 and maximum MWK 750,000 per transaction. Acedia validates the configured subscription amount against this range.
- TelcoMW's public API documentation lists `wallet` and `card` channels and identifies Visa card payments as provided by Standard Bank. Its public receive-payment example does not document a hosted Visa checkout URL/redirect field. Acedia supports common hosted URL fields if returned, but a live Visa cardholder flow cannot be considered complete until TelcoMW confirms the account's card checkout response/redirect behaviour and it is tested with their sandbox or a low-value live test.
- TelcoMW's public documentation states Visa settlement can take 2–3 minutes; the status-check action is provided for delayed settlement.
- The third-party gateway pricing published by TelcoMW is 3% per transaction with no setup fee. Confirm this commercial arrangement with TelcoMW before production launch.
- This build does not add international PayPal. PayPal is a separate international checkout integration and needs its own merchant-account and Malawi withdrawal validation.

## Testing status
Completed checks: `node --check` passed for `server/src/index.js`, `server/src/db.js` and `scripts/source-audit.mjs`; the source audit passed 155 checks; ZIP integrity is checked after packaging. The dependency installation attempt timed out, so the Vite/React production build and JSX compilation could not be run. No TelcoMW credentials, provider sandbox, production database, card checkout or live payment have been supplied or exercised. Do not advertise online payments as live until those end-to-end checks pass.
