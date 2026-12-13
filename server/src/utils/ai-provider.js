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
  if (!response.ok) throw new Error(`Provider returned HTTP ${response.status}`);
  const result = await response.json();
  const text = result.choices?.[0]?.message?.content;
  if (typeof text !== 'string' || !text.trim()) throw new Error('Empty AI response');
  return text;
}

// One tool-use turn. `messages` use the OpenAI shape: {role:'user'|'assistant'|'tool', content, tool_calls?, tool_call_id?}.
// tools: [{ name, description, parameters (JSON schema) }]. Returns { text, toolCalls: [{ id, name, args }], message }
// where `message` is the assistant turn to append before the tool results.
export async function chatWithTools(config, system, messages, tools, signal) {
  if (config.provider === 'anthropic') {
    const client = new Anthropic({ apiKey: config.key, maxRetries: 0, timeout: config.timeout });
    const converted = [];
    for (const m of messages) {
      if (m.role === 'tool') {
        const block = { type: 'tool_result', tool_use_id: m.tool_call_id, content: m.content };
        const last = converted.at(-1);
        if (last?.role === 'user' && Array.isArray(last.content) && last.content[0]?.type === 'tool_result') last.content.push(block);
        else converted.push({ role: 'user', content: [block] });
      } else if (m.role === 'assistant' && m.raw) converted.push({ role: 'assistant', content: m.raw });
      else converted.push({ role: m.role, content: m.content });
    }
    const result = await client.messages.create({
      model: config.model, max_tokens: AI_LIMITS.output, system, messages: converted,
      tools: tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.parameters })),
    }, { signal });
    if (result.stop_reason === 'refusal') throw new Error('AI reply unusable');
    const text = result.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
    const toolCalls = result.content.filter((b) => b.type === 'tool_use').map((b) => ({ id: b.id, name: b.name, args: b.input || {} }));
    // The raw blocks are replayed unchanged on the next round.
    return { text, toolCalls, message: { role: 'assistant', content: text, raw: result.content } };
  }
  const headers = { 'Content-Type': 'application/json' };
  if (config.key) headers.Authorization = `Bearer ${config.key}`;
  if (config.provider === 'openrouter') headers['X-Title'] = 'REQORA';
  const response = await fetch(`${config.url}/chat/completions`, {
    method: 'POST', signal, redirect: 'error', headers,
    body: JSON.stringify({
      model: config.model, stream: false,
      messages: [{ role: 'system', content: system }, ...messages.map(({ raw, ...m }) => m)],
      tools: tools.map((t) => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.parameters } })),
      tool_choice: 'auto',
      ...(config.provider === 'openai' ? { max_completion_tokens: AI_LIMITS.output } : { max_tokens: AI_LIMITS.output }),
    }),
  });
  if (!response.ok) throw new Error(`Provider returned HTTP ${response.status}`);
  const msg = (await response.json()).choices?.[0]?.message;
  if (!msg) throw new Error('Empty AI response');
  const calls = Array.isArray(msg.tool_calls) ? msg.tool_calls : [];
  const toolCalls = calls.map((c, i) => {
    let args = {};
    try { args = typeof c.function?.arguments === 'string' ? JSON.parse(c.function.arguments || '{}') : (c.function?.arguments || {}); } catch { args = {}; }
    return { id: c.id || `call_${i}`, name: c.function?.name, args };
  });
  const text = typeof msg.content === 'string' ? msg.content : '';
  return { text, toolCalls, message: { role: 'assistant', content: text, ...(calls.length && { tool_calls: calls.map((c, i) => ({ ...c, id: c.id || `call_${i}`, type: 'function' })) }) } };
}

// Models the configured key can use, straight from the provider (GET /models), sorted by name.
export async function listModels(config) {
  const signal = AbortSignal.timeout(12000);
  if (config.provider === 'anthropic') {
    const client = new Anthropic({ apiKey: config.key, maxRetries: 0, timeout: 12000 });
    const ids = [];
    for await (const m of client.models.list({ limit: 100 })) ids.push(m.id);
    return ids.sort();
  }
  const headers = {};
  if (config.key) headers.Authorization = `Bearer ${config.key}`;
  const response = await fetch(`${config.url}/models`, { headers, signal, redirect: 'error' });
  if (!response.ok) throw new Error(`Provider returned HTTP ${response.status}`);
  const body = await response.json();
  const rows = Array.isArray(body?.data) ? body.data : Array.isArray(body?.models) ? body.models : Array.isArray(body) ? body : [];
  return [...new Set(rows.map((m) => String(m?.id || m?.name || m || '').replace(/^models\//, '')).filter(Boolean))].sort().slice(0, 500);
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
