# REQORA assistant

The floating assistant is available throughout the application, for guests too (guests cannot look up orders). English, Urdu and Roman Urdu are supported. Conversations stay in browser memory and clear when the account changes or the user clears the conversation.

## Enable in Railway

Set `ANTHROPIC_API_KEY` in the **server service's environment variables**, then redeploy. Nothing else is needed. Models are set in `server/src/config/ai.js`: `claude-sonnet-5-5` for the chat assistant and `claude-haiku-5-5` for request autofill. The chat call enables Anthropic's server-side refusal fallback (`fallbacks: "default"`). Credentials never enter browser responses, settings records or source control.

## Behaviour and boundaries

- `POST /api/ai/chat`: optional sign-in; 20 requests per 10 minutes per user (per IP for guests). Body: `message`, optional `history` of at most six user/assistant messages, optional interface `language` (`en` or `ur`). Each message is capped at 1,200 characters.
- The provider handles intent, product search terms and general navigation guidance. Product prices/stock and order/payment statuses are rendered separately from database records, never from generated prose. Product search follows the catalogue's active/approval/suspended-seller restrictions.
- Order lookups include only orders where the current user is buyer or seller. Even admins cannot retrieve other users' orders through the assistant. Addresses, payment credentials, private messages and customer profiles are not included.
- The assistant has no write tools. It cannot post requests, accept offers, purchase, pay, cancel or change account information. Manual flows remain independent.
- Messages/history go to the chosen AI provider; the UI discloses this. Database product/order records are not sent to the model. Server code does not log message content or provider error bodies.
- Missing configuration, invalid provider responses, API failures and an eight-second total deadline return `available: false`, `code: AI_UNAVAILABLE` and localized guidance. Manual navigation links remain usable.
- The rate limiter is process-local, consistent with this app's current deployment. Multiple server replicas would need a shared rate-limit store.
- `POST /api/ai/extract-request` (buyers): turns the wizard's title/description into suggested fields (category from the real category list, PKR budgets, specs). The server sanitises the result; the buyer ticks what to apply.

## Validation

From `server/`, run `node --test tests/chatbot.test.js` with a test `JWT_SECRET` and `NODE_ENV=test`. Tests mock provider/database reads and never spend API credits or alter the database. They cover guest access, user isolation, catalogue visibility, rate limits, input limits, language fallback, provider errors and timeout cancellation.

Real provider responses require valid Railway credentials and an available model; mocked tests do not establish live model quality or availability.
