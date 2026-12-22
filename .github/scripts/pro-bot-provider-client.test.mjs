import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import test from 'node:test'

import {
  completionDiagnostics,
  parseStructuredContent,
  requestCompletion,
  runRole,
  validateRoleOutput
} from './pro-bot-provider-client.mjs'

const primaryOutput = { type: 'bug', priority: 'P2', scope: 'local' }
const advancedOutput = {
  summary: 'The close action leaves the window visible.',
  impact: 'Users may need to close the window again.',
  duplicate_assessment: {
    likely_duplicate: false,
    rationale: 'The comparison describes a different trigger.'
  },
  decision_card: {
    recommendation: 'investigate',
    confidence: 'medium',
    next_steps: ['Reproduce the close action', 'Inspect the close event handler']
  }
}

const lunaEnvironment = {
  AI_CI_ENABLED: 'true',
  AI_CI_PROVIDER: 'openai',
  AI_CI_MODEL: 'openai/gpt-6-luna',
  AI_CI_FALLBACK_ENABLED: 'false',
  OPENAI_API_KEY: 'synthetic-test-key'
}

await test('generic parser accepts arbitrary JSON objects and does not impose smoke-test values', () => {
  const parsed = parseStructuredContent('{"category":"custom","score":7}')
  assert.equal(parsed.jsonParseStatus, 'valid_json')
  assert.equal(parsed.status, 'valid_object')
  assert.deepEqual(parsed.value, { category: 'custom', score: 7 })
  assert.equal(parseStructuredContent('null').status, 'valid_non_object')
  assert.equal(parseStructuredContent('{broken').status, 'invalid_json')
  assert.equal(parseStructuredContent(undefined).status, 'missing_content')
  assert.equal(parseStructuredContent([{ type: 'text', text: '{}' }]).status, 'non_text_content')
})

await test('Primary validates classification, priority, and scope independently', () => {
  const parsed = parseStructuredContent(JSON.stringify(primaryOutput))
  const validation = validateRoleOutput('primary', parsed.value)
  assert.equal(validation.status, 'valid_primary_classification')
  assert.equal(validation.valid, true)
  assert.equal(validateRoleOutput('primary', { ...primaryOutput, priority: 'urgent' }).valid, false)
  assert.equal(validateRoleOutput('primary', { ...primaryOutput, extra: 'value' }).valid, false)
})

await test('Advanced validates duplicate assessment and Decision Card independently', () => {
  const parsed = parseStructuredContent(JSON.stringify(advancedOutput))
  const validation = validateRoleOutput('advanced', parsed.value)
  assert.equal(validation.status, 'valid_advanced_analysis')
  assert.equal(validation.valid, true)
  assert.equal(
    validateRoleOutput('advanced', {
      ...advancedOutput,
      decision_card: { ...advancedOutput.decision_card, next_steps: [] }
    }).valid,
    false
  )
})

await test('diagnostics retain Usage for invalid JSON without retaining model content', () => {
  const parsed = parseStructuredContent('null')
  const diagnostics = completionDiagnostics(
    {
      model: 'agent/deepseek-v3.2(free)',
      choices: [{ finish_reason: 'length', message: { content: 'null' } }],
      usage: {
        prompt_tokens: 14,
        completion_tokens: 128,
        total_tokens: 142,
        completion_tokens_details: { reasoning_tokens: 111 }
      }
    },
    parsed,
    { status: 'valid_non_object' }
  )

  assert.equal(diagnostics.finishReason, 'length')
  assert.equal(diagnostics.contentLengthBytes, 4)
  assert.equal(diagnostics.jsonParseStatus, 'valid_json')
  assert.equal(diagnostics.schemaStatus, 'valid_non_object')
  assert.equal(diagnostics.inputTokens, 14)
  assert.equal(diagnostics.outputTokens, 128)
  assert.equal(diagnostics.reasoningTokens, 111)
  assert.equal(diagnostics.totalTokens, 142)
  assert.equal(Object.hasOwn(diagnostics, 'content'), false)
  assert.equal(Object.hasOwn(diagnostics, 'value'), false)
})

await test('provider failure is not retried and response body is suppressed', async () => {
  let calls = 0
  const provider = {
    name: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    apiKey: 'synthetic-test-key',
    maxRetries: 0
  }

  await assert.rejects(
    requestCompletion(
      provider,
      { model: 'synthetic' },
      {
        fetchImplementation: async (url, options) => {
          calls += 1
          assert.equal(url, 'https://api.openai.com/v1/chat/completions')
          assert.equal(options.method, 'POST')
          assert.ok(options.signal)
          return new Response('synthetic rate-limit details', { status: 429 })
        }
      }
    ),
    /HTTP 429; response body suppressed/
  )
  assert.equal(calls, 1)
})

await test('HTTP 402 is not retried and the response body is suppressed', async () => {
  let calls = 0
  const provider = {
    name: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    apiKey: 'synthetic-test-key',
    maxRetries: 0
  }

  await assert.rejects(
    requestCompletion(
      provider,
      {},
      {
        fetchImplementation: async () => {
          calls += 1
          return new Response('synthetic billing details', { status: 402 })
        }
      }
    ),
    (error) => error.message === 'OpenAI: HTTP 402; response body suppressed'
  )
  assert.equal(calls, 1)
})

await test('actual role request routes to Luna without local spending limits', async () => {
  let calls = 0
  const result = await runRole('primary', {
    environment: lunaEnvironment,
    fetchImplementation: async (url, options) => {
      calls += 1
      assert.equal(url, 'https://api.openai.com/v1/chat/completions')
      assert.equal(JSON.parse(options.body).model, 'openai/gpt-6-luna')
      return Response.json({
        choices: [{ message: { content: JSON.stringify(primaryOutput) } }],
        usage: { prompt_tokens: 40, completion_tokens: 8, total_tokens: 48, cost: '0.00001' }
      })
    }
  })
  assert.equal(calls, 1)
  assert.equal(result.provider, 'openai')
})

await test('actual role request is OFF by default and rejects DeepSeek, fallback, and invalid models pre-request', async () => {
  let calls = 0
  const fetchImplementation = async () => {
    calls += 1
    return Response.json({})
  }
  assert.deepEqual(await runRole('primary', { environment: {}, fetchImplementation }), { status: 'disabled' })
  for (const settings of [
    { ...lunaEnvironment, AI_CI_PROVIDER: 'deepseek', AI_CI_MODEL: 'deepseek-chat' },
    { ...lunaEnvironment, AI_CI_FALLBACK_ENABLED: 'true' },
    { ...lunaEnvironment, AI_CI_MODEL: 'openai/invalid' }
  ])
    await assert.rejects(runRole('primary', { environment: settings, fetchImplementation }))
  assert.equal(calls, 0)
})

await test('actual role provider failure is surfaced without a fallback request', async () => {
  let calls = 0
  await assert.rejects(
    runRole('primary', {
      environment: lunaEnvironment,
      fetchImplementation: async () => {
        calls += 1
        return new Response('synthetic provider error', { status: 503 })
      }
    }),
    /OpenAI: HTTP 503/
  )
  assert.equal(calls, 1)
})

await test('malformed role output fails without a second provider request', async () => {
  let calls = 0
  await assert.rejects(
    runRole('primary', {
      environment: lunaEnvironment,
      fetchImplementation: async () => {
        calls += 1
        return Response.json({
          choices: [{ finish_reason: 'stop', message: { content: '{bad json' } }],
          usage: { prompt_tokens: 5, completion_tokens: 5, total_tokens: 10 }
        })
      }
    }),
    /structured output validation failed/
  )
  assert.equal(calls, 1)
})

await test('native fetch timeout is bounded and handled', async () => {
  const server = createServer((request, response) => {
    if (request.url === '/chat/completions') return
    response.writeHead(404).end()
  })
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })

  try {
    const address = server.address()
    await assert.rejects(
      requestCompletion(
        { name: 'Mock', baseUrl: `http://127.0.0.1:${address.port}`, apiKey: 'synthetic-test-key' },
        {},
        { maxRetries: 0, requestTimeoutMs: 80 }
      ),
      (error) => error.message === 'Mock: request failed or timed out; details suppressed'
    )
  } finally {
    server.closeAllConnections()
    await new Promise((resolve) => server.close(resolve))
  }
})
