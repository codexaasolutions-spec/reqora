// AI is provider-neutral. Everything comes from server env vars (Railway), never from the client or git:
//   AI_PROVIDER  openai | gemini | xai | groq | openrouter | deepseek | mistral | perplexity | together | ollama | lmstudio | anthropic | custom
//   AI_MODEL     the chat model name for that provider (required)
//   AI_FAST_MODEL optional cheaper model for short extraction tasks (defaults to AI_MODEL)
//   AI_API_KEY   the key (or the provider-specific variable below); local providers need none
//   AI_BASE_URL  optional; required for "custom" (any OpenAI-compatible /v1 endpoint)
//   AI_TIMEOUT_MS optional, default 8000 (raise it for slow local models, max 60000)
export const AI_PROVIDERS = {
  openai: { url: 'https://api.openai.com/v1', keyVar: 'OPENAI_API_KEY' },
  gemini: { url: 'https://generativelanguage.googleapis.com/v1beta/openai', keyVar: 'GEMINI_API_KEY' },
  xai: { url: 'https://api.x.ai/v1', keyVar: 'XAI_API_KEY' },
  groq: { url: 'https://api.groq.com/openai/v1', keyVar: 'GROQ_API_KEY' },
  openrouter: { url: 'https://openrouter.ai/api/v1', keyVar: 'OPENROUTER_API_KEY' },
  deepseek: { url: 'https://api.deepseek.com/v1', keyVar: 'DEEPSEEK_API_KEY' },
  mistral: { url: 'https://api.mistral.ai/v1', keyVar: 'MISTRAL_API_KEY' },
  perplexity: { url: 'https://api.perplexity.ai', keyVar: 'PERPLEXITY_API_KEY' },
  together: { url: 'https://api.together.xyz/v1', keyVar: 'TOGETHER_API_KEY' },
  ollama: { url: 'http://localhost:11434/v1', local: true },
  lmstudio: { url: 'http://localhost:1234/v1', local: true },
  anthropic: { keyVar: 'ANTHROPIC_API_KEY' },
  custom: { keyOptional: true },
};
const ALIASES = { gpt: 'openai', chatgpt: 'openai', google: 'gemini', grok: 'xai', claude: 'anthropic', local: 'ollama' };

export function getAIConfig(source = process.env) {
  const name = String(source.AI_PROVIDER || '').toLowerCase().trim();
  const provider = ALIASES[name] || name;
  const preset = AI_PROVIDERS[provider];
  const model = String(source.AI_MODEL || '').trim();
  if (!preset || !model) return null;
  const key = String(source.AI_API_KEY || (preset.keyVar && source[preset.keyVar]) || '').trim();
  if (!key && !preset.local && !preset.keyOptional) return null;
  const url = String(source.AI_BASE_URL || preset.url || '').trim().replace(/\/+$/, '');
  if (provider !== 'anthropic' && !url) return null;
  const timeout = Math.min(60000, Math.max(2000, Number(source.AI_TIMEOUT_MS) || 8000));
  return { provider, key, url, model, fastModel: String(source.AI_FAST_MODEL || '').trim() || model, timeout };
}

export const AI_LIMITS = { timeout: 8000, message: 1200, history: 6, output: 800 };
