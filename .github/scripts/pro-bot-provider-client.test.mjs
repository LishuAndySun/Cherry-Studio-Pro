import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import test from 'node:test'

import {
  completionDiagnostics,
  estimateSiliconFlowCost,
  formatProviderHttpError,
  parseStructuredContent,
  requestCompletion
} from './pro-bot-provider-client.mjs'

test('validates a structured JSON object without retaining response text in diagnostics', () => {
  const parsed = parseStructuredContent('{"type":"bug","priority":"P2"}')
  const diagnostics = completionDiagnostics(
    {
      model: 'openai/gpt-oss-20b',
      choices: [
        {
          finish_reason: 'stop',
          message: { content: '{"type":"bug","priority":"P2"}' }
        }
      ],
      usage: {
        prompt_tokens: 12,
        completion_tokens: 9,
        total_tokens: 21,
        completion_tokens_details: { reasoning_tokens: 2 }
      }
    },
    parsed
  )

  assert.equal(parsed.status, 'valid_object')
  assert.equal(parsed.value.type, 'bug')
  assert.equal(diagnostics.finishReason, 'stop')
  assert.equal(diagnostics.contentLengthBytes, 30)
  assert.equal(diagnostics.jsonParseStatus, 'valid_json')
  assert.equal(diagnostics.inputTokens, 12)
  assert.equal(diagnostics.outputTokens, 9)
  assert.equal(diagnostics.reasoningTokens, 2)
  assert.equal(diagnostics.totalTokens, 21)
  assert.equal(diagnostics.returnedModel, 'openai/gpt-oss-20b')
  assert.equal(Object.hasOwn(diagnostics, 'content'), false)
  assert.equal(Object.hasOwn(diagnostics, 'value'), false)
})

test('captures usage and finish reason when JSON mode returns a valid non-object', () => {
  const parsed = parseStructuredContent('null')
  const diagnostics = completionDiagnostics(
    {
      choices: [{ finish_reason: 'length', message: { content: 'null' } }],
      usage: {
        prompt_tokens: 14,
        completion_tokens: 128,
        total_tokens: 142,
        completion_tokens_details: { reasoning_tokens: 111 }
      }
    },
    parsed
  )

  assert.equal(parsed.status, 'valid_non_object')
  assert.equal(diagnostics.finishReason, 'length')
  assert.equal(diagnostics.contentLengthBytes, 4)
  assert.equal(diagnostics.jsonParseStatus, 'valid_json')
  assert.equal(diagnostics.inputTokens, 14)
  assert.equal(diagnostics.outputTokens, 128)
  assert.equal(diagnostics.reasoningTokens, 111)
  assert.ok(Math.abs(estimateSiliconFlowCost(diagnostics) - 0.0000236) < 1e-12)
})

test('distinguishes invalid, missing, and non-text JSON content', () => {
  assert.equal(parseStructuredContent('{not-json').status, 'invalid_json')
  assert.equal(parseStructuredContent(undefined).status, 'missing_content')
  assert.equal(parseStructuredContent([{ type: 'text', text: '{}' }]).status, 'non_text_content')
  assert.equal(parseStructuredContent('{"type":"bug"}').status, 'valid_object_missing_required_fields')
  assert.equal(parseStructuredContent('{"type":"feature","priority":"P1"}').status, 'valid_object_invalid_values')
})

test('suppresses provider error bodies', () => {
  const error = formatProviderHttpError('CherryIN', 403)
  assert.equal(error, 'CherryIN: HTTP 403; response body suppressed')
  assert.equal(error.includes('secret'), false)
})

test('mock provider request sends one completion request and suppresses error bodies', async () => {
  let calls = 0
  const provider = {
    name: 'CherryIN',
    baseUrl: 'https://open.cherryin.net/v1',
    apiKey: 'synthetic-test-key'
  }

  await assert.rejects(
    requestCompletion(provider, { model: 'synthetic' }, async (url, options) => {
      calls += 1
      assert.equal(url, 'https://open.cherryin.net/v1/chat/completions')
      assert.equal(options.method, 'POST')
      assert.ok(options.signal)
      return new Response('synthetic secret response', { status: 429 })
    }),
    (error) => {
      assert.equal(error.message, 'CherryIN: HTTP 429; response body suppressed')
      assert.equal(error.message.includes('synthetic'), false)
      return true
    }
  )
  assert.equal(calls, 1)
})

test('native fetch timeout is handled with an AbortSignal', async () => {
  const server = createServer((request, response) => {
    if (request.url === '/slow') return
    response.writeHead(404).end()
  })
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })

  try {
    const address = server.address()
    await assert.rejects(
      fetch(`http://127.0.0.1:${address.port}/slow`, { signal: AbortSignal.timeout(80) }),
      (error) => error?.name === 'TimeoutError' || error?.name === 'AbortError'
    )
  } finally {
    server.closeAllConnections()
    await new Promise((resolve) => server.close(resolve))
  }
})
