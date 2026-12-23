import assert from 'node:assert/strict'
import test from 'node:test'

import { classify, labelPlan } from './classify.mjs'
import { applyLabels } from './label.mjs'

void test('classifies translation and advanced technical requests deterministically', () => {
  assert.equal(classify('Please translate this'), 'translate')
  assert.equal(classify('Crash report', 'Here is a stack trace and suspected memory leak'), 'advanced')
  assert.equal(classify('Feature request'), 'primary')
  assert.equal(classify('Translate this crash stack trace'), 'translate')
})

void test('queues every category and preserves manually added labels', () => {
  assert.deepEqual(labelPlan('Simple question', '', []), ['ai:pending'])
  assert.deepEqual(labelPlan('Translate this', '', []), ['ai:pending', 'ai:translate'])
  assert.deepEqual(labelPlan('Crash stack trace', '', []), ['ai:pending', 'ai:advanced'])
  assert.deepEqual(labelPlan('Any PR', '', [], true), ['ai:pending'])
  assert.deepEqual(labelPlan('simple', '', ['ai:pending']), [])
  assert.deepEqual(labelPlan('simple', '', ['ai:advanced', 'bug']), ['ai:pending'])
  assert.deepEqual(labelPlan('Translate this', '', ['custom']), ['ai:pending', 'ai:translate'])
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
      assert.deepEqual(added, ['ai:pending', 'ai:translate'])
      issueLabels.push(...added.map((name) => ({ name })))
      return Response.json(issueLabels)
    }
    return new Response('[]', { status: 200 })
  }
  assert.equal(await applyLabels({ env, request }), 'labeled')
  assert.deepEqual(
    repositoryLabels.map(({ name }) => name),
    ['ai:pending', 'ai:advanced', 'ai:translate']
  )
  assert.equal(
    calls.filter(({ url, options }) => url.includes('/issues/4/labels') && options.method === 'POST').length,
    1
  )
  assert.equal(await applyLabels({ env, request }), 'unchanged')
  assert.equal(repositoryLabels.length, 3)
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
