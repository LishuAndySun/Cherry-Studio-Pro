import assert from 'node:assert/strict'
import test from 'node:test'

import { classify, labelPlan, repositoryType } from './classify.mjs'
import { applyLabels } from './label.mjs'

void test('classifies translation and advanced technical requests deterministically', () => {
  assert.equal(classify('Please translate this'), 'translate')
  assert.equal(classify('Crash report', 'Here is a stack trace and suspected memory leak'), 'advanced')
  assert.equal(classify('Feature request'), 'primary')
  assert.equal(classify('Translate this crash stack trace'), 'translate')
})

void test('queues every category and preserves manually added labels', () => {
  assert.deepEqual(labelPlan('Simple question', '', []).slice(0, 1), ['ai:pending'])
  assert.ok(labelPlan('Translate this', '', []).includes('ai:translate'))
  assert.ok(labelPlan('Crash stack trace', '', []).includes('ai:advanced'))
  assert.ok(labelPlan('Any PR', '', [], true).includes('ai:pending'))
  assert.deepEqual(labelPlan('simple', '', ['ai:pending']).includes('ai:pending'), false)
  assert.deepEqual(labelPlan('simple', '', ['ai:advanced', 'bug']).includes('ai:pending'), true)
  assert.deepEqual(labelPlan('Translate this', '', ['custom']).slice(0, 2), ['ai:pending', 'ai:translate'])
})

void test('classifies six types, scope, and initial status without conflicting with human labels', () => {
  const cases = [
    ['Crash on launch', 'type:bug'],
    ['Add a new feature', 'type:feature'],
    ['Please document setup', 'type:documentation'],
    ['Refactor the cache', 'type:refactor'],
    ['How do I configure this?', 'type:enhancement'],
    ['Implement build pipeline', 'type:feature']
  ]
  for (const [title, expected] of cases) assert.ok(labelPlan(title, '', []).includes(expected))
  assert.ok(labelPlan('Upstream issue', 'official Cherry Studio', []).includes('scope:upstream'))
  assert.ok(labelPlan('Simple issue', '', []).includes('status:triage'))
  assert.deepEqual(labelPlan('Crash', '', ['type:feature', 'scope:pro', 'status:blocked']), ['ai:pending'])
})

void test('maps all model type values to defined compact repository labels', () => {
  const cases = [
    ['bug', 'bug'],
    ['feature', 'feature'],
    ['documentation', 'documentation'],
    ['infrastructure', 'infrastructure'],
    ['enhancement', 'enhancement'],
    ['refactor', 'refactor'],
    ['task', 'feature'],
    ['question', 'enhancement']
  ]
  for (const [modelType, expected] of cases) {
    const label = `type:${repositoryType(modelType)}`
    assert.equal(label, `type:${expected}`)
    assert.ok(!/^(type|scope|status):\s/u.test(label))
    assert.ok(!['type:task', 'type:question'].includes(label))
  }
})

void test('never emits spaced type, scope, status, or priority names', () => {
  const additions = labelPlan('Crash upstream', 'official Cherry Studio', [])
  assert.ok(additions.includes('type:bug'))
  assert.ok(additions.includes('scope:upstream'))
  assert.ok(additions.includes('status:triage'))
  assert.ok(additions.every((name) => !/^(type|scope|status|priority):\s/u.test(name)))
})

void test('creates missing repository labels and adds queue labels without replacing existing labels', async () => {
  const env = {
    GH_REPOSITORY: 'owner/repo',
    GH_NUMBER: '4',
    GH_TITLE: 'Please translate',
    GH_BODY: '',
    GH_LABELS: '[]',
    GH_TOKEN: 'mock'
  }
  const calls = []
  const repositoryLabels = [{ name: 'ai:pending' }]
  const issueLabels = [{ name: 'bug' }]
  const request = async (url, options) => {
    calls.push({ url, options })
    if (url.endsWith('/labels?per_page=100')) return Response.json(repositoryLabels)
    if (url.endsWith('/issues/4/labels') && options.method === 'GET') return Response.json(issueLabels)
    if (url.endsWith('/repos/owner/repo/labels') && options.method === 'POST') {
      const label = JSON.parse(options.body)
      repositoryLabels.push({ name: label.name })
      return Response.json(label, { status: 201 })
    }
    if (url.endsWith('/issues/4/labels') && options.method === 'POST') {
      const added = JSON.parse(options.body).labels
      assert.deepEqual(added, ['ai:pending', 'ai:translate', 'type:documentation', 'scope:pro', 'status:triage'])
      issueLabels.push(...added.map((name) => ({ name })))
      return Response.json(issueLabels)
    }
    return new Response('[]', { status: 200 })
  }
  assert.equal(await applyLabels({ env, request }), 'labeled')
  assert.deepEqual(
    repositoryLabels.map(({ name }) => name),
    ['ai:pending']
  )
  assert.equal(
    calls.filter(({ url, options }) => url.includes('/issues/4/labels') && options.method === 'POST').length,
    1
  )
  assert.equal(await applyLabels({ env, request }), 'unchanged')
  assert.equal(repositoryLabels.length, 1)
})

void test('treats concurrent duplicate label creation as idempotent and reports API failures', async () => {
  const env = {
    GH_REPOSITORY: 'owner/repo',
    GH_NUMBER: '4',
    GH_TITLE: 'simple',
    GH_BODY: '',
    GH_IS_PULL_REQUEST: 'false',
    GH_TOKEN: 'mock'
  }
  let labelsRead = false
  const concurrentLabels = new Set()
  const request = async (url, options) => {
    if (url.endsWith('/labels?per_page=100')) {
      labelsRead = true
      return Response.json([...concurrentLabels].map((name) => ({ name })))
    }
    if (url.endsWith('/repos/owner/repo/labels') && options.method === 'POST') {
      const name = JSON.parse(options.body).name
      concurrentLabels.add(name)
      return Response.json({ name }, { status: 422 })
    }
    if (url.endsWith('/issues/4/labels') && options.method === 'GET') return Response.json([])
    if (url.endsWith('/issues/4/labels') && options.method === 'POST') return Response.json([])
    return new Response('', { status: 403 })
  }
  assert.equal(await applyLabels({ env, request }), 'labeled')
  assert.equal(labelsRead, true)
  await assert.rejects(applyLabels({ env, request: async () => new Response('', { status: 500 }) }), /HTTP 500/)
})
