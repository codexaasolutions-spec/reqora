import Anthropic from '@anthropic-ai/sdk';
import { AI_LIMITS } from '../config/ai.js';

// One call to whichever provider is configured. Everything except Anthropic speaks the OpenAI-compatible
// /chat/completions format (OpenAI, Gemini, Grok, Groq, OpenRouter, DeepSeek, Mistral, Ollama, LM Studio, custom).
export async function completeChat(config, system, messages, signal, { fast = false } = {}) {
  const model = fast ? config.fastModel : config.model;
  if (config.provider === 'anthropic') {
    const client = new Anthropic({ apiKey: config.key, maxRetries: 0, timeout: config.timeout });
    const result = await client.messages.create({ model, max_tokens: AI_LIMITS.output, system, messages }, { signal });
    if (result.stop_reason === 'refusal') throw new Error('AI reply unusable');
    const text = result.content.filter((block) => block.type === 'text').map((block) => block.text).join('');
    if (!text.trim()) throw new Error('Empty AI response');
    return text;
  }
  const headers = { 'Content-Type': 'application/json' };
  if (config.key) headers.Authorization = `Bearer ${config.key}`;
  if (config.provider === 'openrouter') headers['X-Title'] = 'REQORA';
  const response = await fetch(`${config.url}/chat/completions`, {
    method: 'POST', signal, redirect: 'error', headers,
    body: JSON.stringify({
      model, messages: [{ role: 'system', content: system }, ...messages], stream: false,
      ...(config.provider === 'openai' ? { max_completion_tokens: AI_LIMITS.output } : { max_tokens: AI_LIMITS.output }),
    }),
  });
  if (!response.ok) throw new Error('AI provider unavailable');
  const result = await response.json();
  const text = result.choices?.[0]?.message?.content;
  if (typeof text !== 'string' || !text.trim()) throw new Error('Empty AI response');
  return text;
}

// Pulls the first JSON object out of a reply (models sometimes wrap it in ``` fences or add a sentence).
export function parseJSON(text) {
  const start = text.indexOf('{'); const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('No JSON in AI response');
  return JSON.parse(text.slice(start, end + 1));
}

export async function extractJSON(config, system, text, signal) {
  return parseJSON(await completeChat(config, system, [{ role: 'user', content: text }], signal, { fast: true }));
}

// Runs `work(signal)` with the time cap; resolves null instead of throwing so callers fall back to the manual flow.
export async function withAITimeout(work, ms = AI_LIMITS.timeout) {
  const controller = new AbortController(); let timer;
  try {
    return await Promise.race([work(controller.signal), new Promise((resolve) => { timer = setTimeout(() => { controller.abort(); resolve(null); }, ms); })]);
  } catch {
    // Not logged: provider errors can echo user text or keys.
    return null;
  } finally { clearTimeout(timer); controller.abort(); }
}
