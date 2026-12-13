# Integrations setup

Everything below is configured from **Admin -> Settings**. Secrets are stored encrypted in MongoDB and are
never shown again in full. Each feature is optional: when it is not set up, REQORA keeps working without it.

## Semantic search (Python AI service + Atlas Vector Search)
See `ai-service/README.md`. Deploy the `ai-service` folder as a second Railway service, then in
Admin -> Settings -> Semantic search paste its URL and token, press Test, turn it on, save, and press
**Index everything**. Create the `reqora_vector` index on `products`, `buyerrequests` and `helparticles` in Atlas.
Used by: product search alternatives, "Already listed: may fit your request", home recommendations,
price suggestions, seller matching for new requests, the assistant's product and help search.

## Card payments (Stripe)
1. Stripe Dashboard -> Developers -> API keys: copy the secret key (`sk_test_...` to try with test cards first).
2. Admin -> Settings -> Card payments: paste it, press Test key, save.
3. Developers -> Webhooks -> Add endpoint: the URL shown in admin, event `checkout.session.completed`.
   Paste the signing secret (`whsec_...`) in admin.
4. Admin -> Settings -> Online payments: choose **Live**. Buyers choosing Card pay on Stripe's page.
JazzCash and Easypaisa need their own merchant accounts and stay off in live mode. Refunds are made in the
Stripe dashboard; "record refund" on an order only records it in REQORA.

## Browser push notifications
Admin -> Settings -> Browser push: turn on and save (keys are created automatically). Each user then presses
"Turn on" under Settings -> Notifications on every device where they want push.

## SMS
Admin -> Settings -> SMS: Twilio (Account SID, auth token, sender number) or any HTTP gateway (REQORA POSTs
`{"to": "+923001234567", "message": "..."}` with an optional Bearer token). Send a test. Users opt in under
Settings -> Notifications -> SMS and need a phone number on their profile. Only order, offer-accepted and
payment events are sent by SMS.

## Email
Admin -> Settings -> Email notifications (SMTP). Gmail: `smtp.gmail.com`, port 587, an app password.

## Transactions
Checkout and accepting an offer run as MongoDB ACID transactions on Atlas (a replica set). On a local
standalone MongoDB they fall back to step-by-step updates with rollback; nothing needs configuring.
