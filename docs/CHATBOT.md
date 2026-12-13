# REQORA Assistant

A floating assistant (bottom corner, `client/src/components/Assistant.jsx`) in both the public site and the workspaces. It works for guests; signed-in users can also ask about their own orders and requests. English, Urdu and Roman Urdu. The conversation is kept in `sessionStorage` for the tab.

## Enable from the admin panel

Admin → Settings → **AI assistant & request autofill**: choose the provider, enter the model name and paste the API key, then **Test connection** and **Save**. Changes apply within 30 seconds; no redeploy or Railway variables are needed. The key is stored encrypted (AES-256-GCM, derived from `JWT_SECRET`) and only its last 4 characters are ever shown. If `JWT_SECRET` changes, enter the key again. Environment variables below still work as a fallback when nothing is saved in admin.

## Fallback: environment variables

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

- `POST /api/ai/chat` (optional sign-in). Body `{ messages: [{ role, content }] }`: the last 12 are used, 1,000 characters each. 20 requests per 10 minutes per user (per IP for guests). Response `{ reply, links: [{ label, url }] }`.
- The model calls server tools in a loop (at most 4 rounds): `search_products`, `get_my_orders`, `get_order`, `get_my_requests`, `how_reqora_works`, `draft_request`. Each tool reads MongoDB with the normal visibility rules (approved, active, in-stock products from non-suspended sellers; only orders where the user is buyer or seller, even for admins). Guests get "Please sign in" for orders and requests.
- Links under the reply are built by the server from tool results, never from model text. The prompt forbids prices, stock or order status that did not come from a tool, delivery promises and discounts.
- The model needs tool (function) calling. Most hosted models support it; some small local models do not, in which case the assistant shows the unavailable message.
- `POST /api/ai/extract-request` (buyers): `{ text }` up to 2,000 characters. Returns `{ ok: true, fields }` (category mapped to a real category id) or `{ ok: false, reason: "AI unavailable" }`. Used by "Fill details with AI" and by `draft_request`.
- Seller matching: when a request is posted, keywords are stored on `request.matching` (AI-normalised when configured, otherwise raw words) and sellers are scored (category, brand, matching listings, stock, rating) before being notified. The seller feed shows the score and its reasons; "Best match" sorts by it.
- `GET /api/dashboard/insights/summary`: optional 2-3 sentence AI advice from aggregated numbers only, cached 24 h per seller.
- No key, a provider error or the time limit returns HTTP 200 with the unavailable message; every manual flow keeps working. Server code does not log message content or provider errors.

## Validation

From `server/`, run `node --test tests/assistant.test.js` with a test `JWT_SECRET` and `NODE_ENV=test`. Tests mock provider/database reads and never spend API credits or alter the database. They cover guest access, user isolation, catalogue visibility, rate limits, input limits, language fallback, provider errors and timeout cancellation.

Real provider responses require valid Railway credentials and an available model; mocked tests do not establish live model quality or availability.

## Knowledge base (FAQs and policies)

The assistant has a `search_help` tool. It searches the help articles (FAQs and policies such as returns, exchanges, delivery, disputes, offer ranking and seller reliability) and answers from what it finds, instead of guessing. Default articles are created the first time Admin -> Help articles is opened (or the assistant searches), and admins can edit, add, deactivate or delete them there. Search uses MongoDB text search with a keyword fallback.
