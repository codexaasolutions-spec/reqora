import Anthropic from '@anthropic-ai/sdk';
import { AI_LIMITS } from '../config/ai.js';

export async function completeChat(config, system, messages, signal) {
  if (config.provider === 'anthropic') {
    const client = new Anthropic({ apiKey: config.key, maxRetries: 0, timeout: AI_LIMITS.timeout });
    const result = await client.messages.create({ model: config.model, max_tokens: AI_LIMITS.output, system, messages }, { signal });
    return result.content.filter((block) => block.type === 'text').map((block) => block.text).join('');
  }
  const response = await fetch(config.url, {
    method: 'POST', signal, redirect: 'error',
    headers: { Authorization: `Bearer ${config.key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: config.model, messages: [{ role: 'system', content: system }, ...messages], ...(config.provider === 'openai' ? { max_completion_tokens: AI_LIMITS.output } : { max_tokens: AI_LIMITS.output }), stream: false }),
  });
  if (!response.ok) throw new Error('AI provider unavailable');
  const result = await response.json();
  const text = result.choices?.[0]?.message?.content;
  if (typeof text !== 'string' || !text.trim()) throw new Error('Empty AI response');
  return text;
}
