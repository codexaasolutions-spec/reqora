# REQORA assistant

The floating assistant is available throughout the application, for guests too (guests cannot look up orders). English, Urdu and Roman Urdu are supported. Conversations stay in browser memory and clear when the account changes or the user clears the conversation.

## Enable in Railway

Set these in the **server service's environment variables**, then redeploy. Nothing is hardcoded; any provider can be used.

| Variable | Meaning |
| --- | --- |
| `AI_PROVIDER` | `openai` (ChatGPT), `gemini`, `xai` (Grok), `groq`, `openrouter`, `deepseek`, `mistral`, `ollama`, `lmstudio`, `anthropic`, or `custom` |
| `AI_MODEL` | A chat model that provider offers (e.g. `gpt-4o-mini`, `gemini-2.0-flash`, `grok-3-mini`, `llama-3.3-70b-versatile` on Groq, a `:free` model on OpenRouter, `llama3.2` on Ollama) |
| `AI_API_KEY` | The provider's key. Provider-specific names also work (`OPENAI_API_KEY`, `GEMINI_API_KEY`, `XAI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`, ...). Not needed for Ollama/LM Studio. |
| `AI_BASE_URL` | Optional. Required for `custom` (any OpenAI-compatible `/v1` endpoint); also to point Ollama/LM Studio at another host. |
| `AI_FAST_MODEL` | Optional cheaper model for request autofill; defaults to `AI_MODEL`. |
| `AI_TIMEOUT_MS` | Optional, default 8000 (max 60000). Raise it for slow local models. |

Free options: Gemini and Groq have free API tiers; OpenRouter has free models; Ollama/LM Studio run models locally at no cost (the server must be able to reach them; Railway cannot reach `localhost` on your PC). All providers except Anthropic use the OpenAI-compatible chat-completions format.

## Behaviour and boundaries

- `POST /api/ai/chat`: optional sign-in; 20 requests per 10 minutes per user (per IP for guests). Body: `message`, optional `history` of at most six user/assistant messages, optional interface `language` (`en` or `ur`). Each message is capped at 1,200 characters.
- The provider handles intent, product search terms and general navigation guidance. Product prices/stock and order/payment statuses are rendered separately from database records, never from generated prose. Product search follows the catalogue's active/approval/suspended-seller restrictions.
- Order lookups include only orders where the current user is buyer or seller. Even admins cannot retrieve other users' orders through the assistant. Addresses, payment credentials, private messages and customer profiles are not included.
- The assistant has no write tools. It cannot post requests, accept offers, purchase, pay, cancel or change account information. Manual flows remain independent.
- Messages/history go to the configured AI provider; the UI discloses this. Database product/order records are not sent to the model. Server code does not log message content or provider error bodies.
- Missing configuration, invalid provider responses, API failures and an eight-second total deadline return `available: false`, `code: AI_UNAVAILABLE` and localized guidance. Manual navigation links remain usable.
- The rate limiter is process-local, consistent with this app's current deployment. Multiple server replicas would need a shared rate-limit store.
- `POST /api/ai/extract-request` (buyers): turns the wizard's title/description into suggested fields (category from the real category list, PKR budgets, specs). The server sanitises the result; the buyer ticks what to apply.

## Validation

From `server/`, run `node --test tests/chatbot.test.js` with a test `JWT_SECRET` and `NODE_ENV=test`. Tests mock provider/database reads and never spend API credits or alter the database. They cover guest access, user isolation, catalogue visibility, rate limits, input limits, language fallback, provider errors and timeout cancellation.

Real provider responses require valid Railway credentials and an available model; mocked tests do not establish live model quality or availability.
