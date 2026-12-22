import assert from 'node:assert/strict'
import test from 'node:test'

import { ModelSwitchConfigurationError, resolveModelSwitch } from './model-switch.mjs'

test('defaults off', () => {
  assert.equal(resolveModelSwitch({}).enabled, false)
})

await test('resolves the approved OpenAI model', () => {
  assert.deepEqual(
    resolveModelSwitch({ AI_CI_ENABLED: 'true', AI_CI_PROVIDER: 'openai', AI_CI_MODEL: 'openai/gpt-6-luna' }),
    { enabled: true, provider: 'openai', model: 'openai/gpt-6-luna', fallbackEnabled: false }
  )
})

await test('rejects DeepSeek while disabled', () => {
  assert.throws(
    () => resolveModelSwitch({ AI_CI_ENABLED: 'true', AI_CI_PROVIDER: 'deepseek', AI_CI_MODEL: 'deepseek-chat' }),
    ModelSwitchConfigurationError
  )
})
