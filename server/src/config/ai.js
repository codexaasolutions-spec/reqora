// Provider, model and credentials are deployment settings, never client settings.
export function getAIConfig(source = process.env) {
  const aliases = { claude: 'anthropic', gpt: 'openai', grok: 'xai', google: 'gemini' };
  const selected = String(source.AI_PROVIDER || '').toLowerCase().trim();
  const provider = aliases[selected] || selected;
  const providers = {
    anthropic: { key: source.ANTHROPIC_API_KEY },
    openai: { key: source.OPENAI_API_KEY, url: 'https://api.openai.com/v1/chat/completions' },
    xai: { key: source.XAI_API_KEY, url: 'https://api.x.ai/v1/chat/completions' },
    gemini: { key: source.GEMINI_API_KEY, url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions' },
  };
  const settings = providers[provider];
  const model = String(source.AI_MODEL || '').trim();
  return settings?.key && model ? { ...settings, provider, model } : null;
}

export const AI_LIMITS = { timeout: 8000, message: 1200, history: 6, output: 600 };
