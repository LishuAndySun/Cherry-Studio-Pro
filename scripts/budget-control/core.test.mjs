import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import policy from '../../.github/budget-control/policy.json' with { type: 'json' }
import { formatOutput } from './cli.mjs'
import {
  deleteEligibleResources,
  fetchAllPages,
  findDuplicateCaches,
  findPotentialCacheOverlaps,
  planArtifactActions,
  planCacheActions,
  withCleanupLock
} from './core.mjs'
import { createGitHubClient } from './github-api.mjs'

const now = Date.parse('2026-12-07T12:00:00Z')
const oldDate = '2026-11-20T12:00:00Z'
const recentDate = '2026-12-06T12:00:00Z'

function artifact(id, name, createdAt = recentDate, runId = id, size = 100) {
  return {
    id,
    name,
    created_at: createdAt,
    size_in_bytes: size,
    expires_at: '2027-01-01T00:00:00Z',
    workflow_run: { id: runId }
  }
}

function run(id, status = 'completed', conclusion = 'success') {
  return { id, status, conclusion }
}

await test('artifact target math respects the 400 MiB warning and the smaller 500 MB plan quota', () => {
  assert.equal(policy.units.artifactWarningBytes, 400 * 1024 * 1024)
  assert.equal(policy.units.artifactManagementTargetBytes, 500 * 1024 * 1024)
  assert.equal(policy.units.artifactPlanQuotaBytes, 500_000_000)
  assert.ok(policy.units.artifactManagementTargetBytes > policy.units.artifactPlanQuotaBytes)
})

await test('JSON report output is parseable and preserves UNKNOWN telemetry', () => {
  const report = { repository: policy.repository, ai: { providerReportedCostUsd: 'UNKNOWN' } }
  const output = formatOutput(report, 'json')
  assert.deepEqual(JSON.parse(output), report)
  assert.ok(output.endsWith('\n'))
})

await test('a newer failed build does not displace the latest successful build', () => {
  const artifacts = [
    artifact(1, 'e2e-build-windows-x64-aaaa', oldDate, 1),
    artifact(2, 'e2e-build-windows-x64-bbbb', recentDate, 2)
  ]
  const { deletions, retained } = planArtifactActions(artifacts, [run(1), run(2, 'completed', 'failure')], policy, {
    now
  })
  assert.deepEqual(
    deletions.map(({ artifact: item }) => item.id),
    [2]
  )
  assert.deepEqual(
    retained.map(({ artifact: item }) => item.id),
    [1]
  )
  assert.ok(retained[0].reasons.includes('latest successful build for platform and architecture'))
})

await test('keeps only the newest successful build per platform and architecture', () => {
  const artifacts = [
    artifact(1, 'e2e-build-windows-x64-aaaa', oldDate, 1),
    artifact(2, 'e2e-build-windows-x64-bbbb', recentDate, 2),
    artifact(3, 'e2e-build-windows-arm64-cccc', recentDate, 3),
    artifact(4, 'e2e-build-macos-arm64-dddd', recentDate, 4),
    artifact(5, 'e2e-build-macos-arm64-eeee', oldDate, 5),
    artifact(6, 'e2e-build-windows-x64-ffff', '2026-12-05T00:00:00Z', 6)
  ]
  const { deletions, retained } = planArtifactActions(
    artifacts,
    [run(1), run(2), run(3), run(4), run(5), run(6)],
    policy,
    { now }
  )
  assert.deepEqual(
    deletions.map(({ artifact: item }) => item.id),
    [1, 5, 6]
  )
  assert.deepEqual(
    retained.filter(({ classification }) => classification.type === 'build').map(({ artifact: item }) => item.id),
    [2, 3, 4]
  )
})

await test('failed, cancelled, and incomplete runs never occupy a successful-build slot', () => {
  const artifacts = [
    artifact(1, 'e2e-build-linux-x64-aaaa', recentDate, 1),
    artifact(2, 'e2e-build-linux-x64-bbbb', oldDate, 2),
    artifact(3, 'e2e-build-linux-x64-cccc', recentDate, 3)
  ]
  const { deletions, retained } = planArtifactActions(
    artifacts,
    [run(1, 'completed', 'failure'), run(2, 'completed', 'cancelled'), run(3, 'in_progress', null)],
    policy,
    { now }
  )
  assert.deepEqual(
    deletions.map(({ artifact: item }) => item.id),
    [1, 2]
  )
  assert.deepEqual(
    retained.map(({ artifact: item }) => item.id),
    [3]
  )
  assert.ok(retained[0].reasons.includes('workflow run is in_progress'))
  assert.ok(retained.every(({ reasons }) => !reasons.includes('latest successful build for platform and architecture')))
})

await test('protects active runs, operator-pinned artifacts, ambiguous builds, and unknown purposes', () => {
  const artifacts = [
    artifact(1, 'e2e-build-linux-aaaa', oldDate, 1),
    artifact(2, 'test-report', oldDate, 2),
    artifact(3, 'test-evidence-windows', oldDate, 3),
    artifact(4, 'release-bundle-private', oldDate, 4)
  ]
  const { deletions, retained } = planArtifactActions(
    artifacts,
    [run(1, 'in_progress'), run(2), run(3), run(4)],
    policy,
    { now, protectedIds: [3] }
  )
  assert.deepEqual(
    deletions.map(({ artifact: item }) => item.id),
    [2]
  )
  assert.deepEqual(
    retained.map(({ artifact: item }) => item.id),
    [1, 3, 4]
  )
})

await test('applies the seven-day test retention and three-day metrics retention', () => {
  const artifacts = [
    artifact(1, 'test-report', oldDate),
    artifact(2, 'test-evidence-macos', recentDate),
    artifact(3, 'ci-metrics-123', '2026-12-01T00:00:00Z'),
    artifact(4, 'ci-metrics-124', recentDate)
  ]
  const { deletions, retained } = planArtifactActions(
    artifacts,
    [1, 2, 3, 4].map((id) => run(id)),
    policy,
    { now }
  )
  assert.deepEqual(
    deletions.map(({ artifact: item }) => item.id),
    [1, 3]
  )
  assert.deepEqual(
    retained.map(({ artifact: item }) => item.id),
    [2, 4]
  )
})

await test('paginates completely, ignores repeated IDs, and rejects incomplete pages', async () => {
  const pages = new Map([
    [1, { total_count: 3, rows: [{ id: 1 }, { id: 2 }] }],
    [2, { total_count: 3, rows: [{ id: 2 }, { id: 3 }] }]
  ])
  const values = await fetchAllPages(
    async (url) => pages.get(Number(new URL(`https://example.test/${url}`).searchParams.get('page'))),
    '/items',
    'rows',
    2
  )
  assert.deepEqual(
    values.map(({ id }) => id),
    [1, 2, 3]
  )
  await assert.rejects(
    fetchAllPages(async () => ({ total_count: 3, rows: [{ id: 1 }] }), '/items', 'rows', 2),
    /Incomplete GitHub pagination/
  )
})

await test('fails closed on GitHub permission errors', async () => {
  const client = createGitHubClient({
    repo: policy.repository,
    token: 'test-token',
    fetchImpl: async () => new Response('forbidden', { status: 403 })
  })
  await assert.rejects(client.artifacts(), /HTTP 403/)
})

await test('identifies only exact duplicate cache identities and delays cleanup below 80 percent', () => {
  const old = '2026-11-01T00:00:00Z'
  const caches = [
    { id: 1, ref: 'refs/heads/main', key: 'same', version: 'v1', size_in_bytes: 3_400_000_000, last_accessed_at: old },
    {
      id: 2,
      ref: 'refs/heads/main',
      key: 'same',
      version: 'v1',
      size_in_bytes: 3_400_000_000,
      last_accessed_at: '2026-12-06T00:00:00Z'
    },
    {
      id: 3,
      ref: 'refs/heads/develop',
      key: 'same',
      version: 'v1',
      size_in_bytes: 1_000_000_000,
      last_accessed_at: old
    }
  ]
  assert.deepEqual(
    findDuplicateCaches(caches).map(({ id }) => id),
    [1]
  )
  assert.equal(planCacheActions(caches, policy, { now }).deletions.length, 0)
  const plan = planCacheActions([{ ...caches[0], size_in_bytes: 8_500_000_000 }], policy, { now })
  assert.deepEqual(
    plan.deletions.map(({ id }) => id),
    [1]
  )
  assert.equal(planCacheActions(caches, policy, { now, activeRuns: [run(10, 'in_progress')] }).deletions.length, 0)
})

await test('reports overlapping lockfile cache keys without treating different keys as safe deletion targets', () => {
  const hash = 'f90e31e800acb4f6b1b97e2a054ec15a18763bb4718e8446c7c9722949820b60'
  const caches = [
    { id: 1, ref: 'refs/heads/main', key: `Linux-pnpm-${hash}`, version: 'same', size_in_bytes: 10 },
    { id: 2, ref: 'refs/heads/main', key: `node-cache-Linux-x64-pnpm-${hash}`, version: 'same', size_in_bytes: 10 }
  ]
  assert.equal(findPotentialCacheOverlaps(caches).length, 1)
  assert.equal(planCacheActions(caches, policy, { now }).deletions.length, 0)
})

await test('dry run performs no deletes and an authorized execution records item failures', async () => {
  let deleteCalls = 0
  const resources = [
    { type: 'artifact', id: 11 },
    { type: 'cache', id: 22 }
  ]
  const dependencies = {
    resources,
    deleteArtifact: async () => {
      deleteCalls += 1
    },
    deleteCache: async () => {
      deleteCalls += 1
      throw new Error('HTTP 403')
    },
    audit: async () => {}
  }
  assert.deepEqual(await deleteEligibleResources({ ...dependencies, authorized: false }), [])
  assert.equal(deleteCalls, 0)
  const result = await deleteEligibleResources({ ...dependencies, authorized: true })
  assert.deepEqual(
    result.map(({ status }) => status),
    ['deleted', 'failed']
  )
  assert.equal(deleteCalls, 2)
})

await test('serializes cleanup with a lock and releases it after completion', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'budget-control-test-'))
  const lock = join(directory, 'cleanup.lock')
  try {
    let release
    let signalStarted
    const started = new Promise((resolve) => {
      signalStarted = resolve
    })
    const held = withCleanupLock(
      lock,
      () =>
        new Promise((resolve) => {
          release = resolve
          signalStarted()
        })
    )
    await started
    await assert.rejects(
      withCleanupLock(lock, async () => {}),
      /already in progress/
    )
    release('done')
    assert.equal(await held, 'done')
    assert.equal(await withCleanupLock(lock, async () => 'next'), 'next')
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})
