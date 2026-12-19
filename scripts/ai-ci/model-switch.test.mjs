import assert from 'node:assert/strict'
import test from 'node:test'

import { ModelSwitchConfigurationError, requestModelCompletion, resolveModelSwitch } from './model-switch.mjs'

await test('defaults off and makes no provider request', async () => {
  let calls = 0
  assert.deepEqual(
    await requestModelCompletion({
      env: {},
      adapters: {
        openai: async () => {
          calls += 1
        }
      }
    }),
    { status: 'disabled' }
  )
  assert.equal(calls, 0)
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

await test('rejects invalid configuration before adapter invocation', async () => {
  let calls = 0
  await assert.rejects(
    requestModelCompletion({
      env: { AI_CI_ENABLED: 'true', AI_CI_PROVIDER: 'openai', AI_CI_MODEL: 'openai/other' },
      adapters: {
        openai: async () => {
          calls += 1
        }
      }
    }),
    ModelSwitchConfigurationError
  )
  assert.equal(calls, 0)
})

await test('provider failure never silently switches provider', async () => {
  const adapters = {
    openai: async () => {
      throw new Error('mock failure')
    },
    deepseek: async () => assert.fail('DeepSeek must not be called')
  }
  await assert.rejects(
    requestModelCompletion({
      env: { AI_CI_ENABLED: 'true', AI_CI_PROVIDER: 'openai', AI_CI_MODEL: 'openai/gpt-6-luna' },
      adapters,
      input: 'mock'
    }),
    /mock failure/
  )
})
