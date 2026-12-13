import Anthropic from '@anthropic-ai/sdk';
import { AI_LIMITS } from '../config/ai.js';

const client = (config) => new Anthropic({ apiKey: config.key, maxRetries: 0, timeout: AI_LIMITS.timeout });

// Text of a finished reply; refusals and cut-off replies count as "AI unavailable".
function textOf(result) {
  if (result.stop_reason === 'refusal' || result.stop_reason === 'max_tokens') throw new Error('AI reply unusable');
  const text = result.content.filter((block) => block.type === 'text').map((block) => block.text).join('');
  if (!text.trim()) throw new Error('Empty AI response');
  return text;
}

// Chat (Sonnet). Low effort keeps replies inside the 8 s budget; JSON shape is enforced by structured outputs.
export async function completeChat(config, system, messages, signal, schema) {
  const result = await client(config).beta.messages.create({
    model: config.model, max_tokens: AI_LIMITS.output, system, messages,
    output_config: { effort: 'low', ...(schema && { format: { type: 'json_schema', schema } }) },
    betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
  }, { signal });
  return textOf(result);
}

// Short extraction tasks (Haiku) that must return JSON matching `schema`.
export async function extractJSON(config, system, text, schema, signal) {
  const result = await client(config).messages.create({
    model: config.fastModel, max_tokens: AI_LIMITS.output, system,
    messages: [{ role: 'user', content: text }],
    output_config: { effort: 'low', format: { type: 'json_schema', schema } },
  }, { signal });
  return JSON.parse(textOf(result));
}

// Runs `work(signal)` with the 8 s cap; resolves null instead of throwing so callers fall back to the manual flow.
export async function withAITimeout(work, ms = AI_LIMITS.timeout) {
  const controller = new AbortController(); let timer;
  try {
    return await Promise.race([work(controller.signal), new Promise((resolve) => { timer = setTimeout(() => { controller.abort(); resolve(null); }, ms); })]);
  } catch {
    // Not logged: provider errors can echo user text.
    return null;
  } finally { clearTimeout(timer); controller.abort(); }
}
