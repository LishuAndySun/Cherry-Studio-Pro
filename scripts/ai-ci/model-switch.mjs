export const OPENAI_MODEL = 'openai/gpt-6-luna'

export class ModelSwitchConfigurationError extends Error {}

export function resolveModelSwitch(env = process.env) {
  const enabled = env.AI_CI_ENABLED ?? 'false'
  const provider = env.AI_CI_PROVIDER ?? 'openai'
  const model = env.AI_CI_MODEL ?? OPENAI_MODEL
  const fallbackEnabled = env.AI_CI_FALLBACK_ENABLED ?? 'false'

  if (!['true', 'false'].includes(enabled))
    throw new ModelSwitchConfigurationError('AI_CI_ENABLED must be true or false')
  if (!['true', 'false'].includes(fallbackEnabled))
    throw new ModelSwitchConfigurationError('AI_CI_FALLBACK_ENABLED must be true or false')
  if (enabled === 'false') return { enabled: false, provider: null, model: null, fallbackEnabled: false }
  if (fallbackEnabled === 'true')
    throw new ModelSwitchConfigurationError('Fallback is unsupported; disable it before requests')
  if (provider === 'deepseek') throw new ModelSwitchConfigurationError('DeepSeek is disabled pending explicit approval')
  if (provider !== 'openai' || model !== OPENAI_MODEL)
    throw new ModelSwitchConfigurationError('Invalid AI_CI_PROVIDER and AI_CI_MODEL combination')
  return { enabled: true, provider, model, fallbackEnabled: false }
}

export async function requestModelCompletion({ env = process.env, adapters, input }) {
  const config = resolveModelSwitch(env)
  if (!config.enabled) return { status: 'disabled' }
  const adapter = adapters[config.provider]
  if (typeof adapter !== 'function')
    throw new ModelSwitchConfigurationError(`No adapter configured for ${config.provider}`)
  try {
    return await adapter({ model: config.model, input })
  } catch (error) {
    if (!config.fallbackEnabled) throw error
    throw new ModelSwitchConfigurationError('Fallback is not configured; refusing provider/model substitution', {
      cause: error
    })
  }
}
