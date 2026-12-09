# Acedia payment automation setup

## Existing Malawi mobile-money integration

Acedia already uses TelcoMW for a single Mobile Money payment choice. TelcoMW identifies Airtel Money or TNM Mpamba from the payer's number. The API key stays on the server. The IPN endpoint is `GET /api/payments/telcomw/ipn`; Acedia treats it only as a signal and calls TelcoMW's payment-status endpoint to verify the reference and amount before activating the school subscription.

Configure these Render environment variables:

- `TELCOMW_API_KEY` — private TelcoMW API key.
- `TELCOMW_API_BASE` — normally `https://oneclient.telcomw.com`.
- `PUBLIC_API_URL` — public HTTPS URL of this Acedia API.
- `TELCOMW_IPN_URL` — `https://YOUR-API-HOST/api/payments/telcomw/ipn`.

## PayPal recurring billing

The school Subscription page now offers PayPal as a separate recurring-billing option. The server creates a PayPal subscription using a pre-created monthly PayPal Plan ID. The browser redirect is not proof of payment. Access is granted only after Acedia verifies the webhook signature with PayPal and processes `PAYMENT.SALE.COMPLETED`. Webhook event IDs are stored to prevent duplicate processing.

Before enabling live PayPal checkout:

1. Confirm the PayPal business account is eligible to receive payments and create subscriptions in its registered country.
2. Create a monthly billing plan in PayPal with the correct international price and currency. The plan price is configured in PayPal; it is not inferred or converted by Acedia.
3. Add the PayPal REST app credentials and plan ID to Render: `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `PAYPAL_PLAN_ID`.
4. Set `PAYPAL_API_BASE=https://api-m.paypal.com` for live, or `https://api-m.sandbox.paypal.com` for sandbox.
5. Register a PayPal webhook at `https://YOUR-API-HOST/api/payments/paypal/webhook` and subscribe to at least `BILLING.SUBSCRIPTION.ACTIVATED`, `BILLING.SUBSCRIPTION.UPDATED`, `BILLING.SUBSCRIPTION.SUSPENDED`, `BILLING.SUBSCRIPTION.PAYMENT.FAILED`, `BILLING.SUBSCRIPTION.CANCELLED`, and `PAYMENT.SALE.COMPLETED`.
6. Put the webhook ID in `PAYPAL_WEBHOOK_ID`. It is the ID returned by PayPal when registering the webhook, not the webhook URL.
7. Set `CLIENT_ORIGIN` to the public HTTPS Acedia website origin.
8. Test with PayPal sandbox accounts before switching to live credentials. Confirm the first payment activates the school and subsequent completed billing events extend access by 30 days.

## Important operating notes

- TelcoMW wallet requests and PayPal subscriptions are separate flows; PayPal recurring billing requires the PayPal Plan to be configured for the desired monthly amount.
- A PayPal approval/activation event alone does not grant access. The first completed payment does.
- Students and parents are never billed individually. A school subscription covers its school community.
- Existing owner controls remain available for manual activation, extension and suspension.
- This implementation currently automates school subscriptions. It does not yet implement a separate independent-teacher subscription record/checkout workflow.
- No payment provider can be considered production-ready until real provider credentials, webhook registration, a successful sandbox/live test, and the actual Malawi account eligibility are confirmed.
