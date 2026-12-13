// The Anthropic key is a deployment secret (Railway env var only); models live here in one place.
export const AI_MODELS = { chat: 'claude-sonnet-5-5', fast: 'claude-haiku-5-5' };

export function getAIConfig(source = process.env) {
  const key = String(source.ANTHROPIC_API_KEY || '').trim();
  return key ? { key, model: AI_MODELS.chat, fastModel: AI_MODELS.fast } : null;
}

export const AI_LIMITS = { timeout: 8000, message: 1200, history: 6, output: 1500 };
