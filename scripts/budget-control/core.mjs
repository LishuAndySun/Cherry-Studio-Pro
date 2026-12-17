import { appendFile, mkdir, open } from 'node:fs/promises'
import { dirname } from 'node:path'

export const ACTIVE_RUN_STATUSES = new Set(['queued', 'in_progress', 'waiting', 'pending', 'requested'])
const TEST_ARTIFACT = /^(test-report|(?:test|smoke)-evidence(?:-|$)|qa-ondemand(?:-|$))/i
const METRICS_ARTIFACT = /^ci-metrics(?:-|$)/i

export async function fetchAllPages(fetchJson, path, collectionKey, perPage = 100) {
  const items = []
  const seen = new Set()
  let page = 1
  let expectedTotal = null

  while (true) {
    const result = await fetchJson(`${path}?per_page=${perPage}&page=${page}`)
    const current = result?.[collectionKey]
    if (!Array.isArray(current)) throw new Error(`Invalid GitHub response: missing ${collectionKey}`)
    if (expectedTotal === null && Number.isInteger(result.total_count)) expectedTotal = result.total_count

    let added = 0
    for (const item of current) {
      if (item?.id === undefined || seen.has(String(item.id))) continue
      seen.add(String(item.id))
      items.push(item)
      added += 1
    }

    if (expectedTotal !== null && items.length >= expectedTotal) break
    if (current.length < perPage || (current.length > 0 && added === 0)) break
    page += 1
  }

  if (expectedTotal !== null && items.length < expectedTotal) {
    throw new Error(`Incomplete GitHub pagination for ${collectionKey}: ${items.length}/${expectedTotal}`)
  }
  return items
}

export function buildRunMap(runs) {
  return new Map(runs.map((run) => [String(run.id), run]))
}

function classifyArtifact(artifact, policy, now) {
  const { name } = artifact
  const buildPattern = new RegExp(policy.buildArtifact.namePattern)
  const build = buildPattern.exec(name)
  if (build) return { type: 'build', group: `${build.groups.platform}/${build.groups.architecture}` }
  if (/^e2e-build-/i.test(name)) return { type: 'unknown-build', group: null }
  if (TEST_ARTIFACT.test(name)) {
    const report = name === 'test-report'
    const days = report ? policy.retentionDays.testReport : policy.retentionDays.testEvidence
    const ageDays = (now - Date.parse(artifact.created_at)) / 86_400_000
    return { type: report ? 'test-report' : 'test-evidence', expired: ageDays >= days }
  }
  if (METRICS_ARTIFACT.test(name)) {
    const ageDays = (now - Date.parse(artifact.created_at)) / 86_400_000
    return { type: 'ci-metrics', expired: ageDays >= policy.retentionDays.ciMetrics }
  }
  return { type: 'unknown', group: null }
}

export function planArtifactActions(artifacts, runs, policy, { now = Date.now(), protectedIds = [] } = {}) {
  const runMap = buildRunMap(runs)
  const protectedSet = new Set(protectedIds.map(String))
  const buildGroups = new Map()
  const classified = artifacts.map((artifact) => {
    const classification = classifyArtifact(artifact, policy, now)
    const run = runMap.get(String(artifact.workflow_run?.id ?? artifact.workflow_run_id ?? ''))
    const record = { artifact, classification, run, reasons: [] }
    if (classification.type === 'build' && run?.status === 'completed' && run?.conclusion === 'success') {
      const group = buildGroups.get(classification.group) ?? []
      group.push(record)
      buildGroups.set(classification.group, group)
    }
    return record
  })

  const keepBuildIds = new Set()
  for (const group of buildGroups.values()) {
    group.sort(
      (a, b) =>
        Date.parse(b.artifact.created_at) - Date.parse(a.artifact.created_at) ||
        Number(b.artifact.id) - Number(a.artifact.id)
    )
    if (group[0]) keepBuildIds.add(String(group[0].artifact.id))
  }

  const deletions = []
  const retained = []
  for (const record of classified) {
    const { artifact, classification, run } = record
    const id = String(artifact.id)
    const protectedByOperator = protectedSet.has(id)
    const activeRun = run && ACTIVE_RUN_STATUSES.has(run.status)
    let deletionReason

    if (protectedByOperator) record.reasons.push('explicitly protected by operator')
    if (activeRun) record.reasons.push(`workflow run is ${run.status}`)
    if (classification.type === 'unknown-build') record.reasons.push('build architecture cannot be established')
    if (classification.type === 'unknown') record.reasons.push('unrecognized artifact purpose; fail-safe retention')
    if (classification.type === 'build' && !run)
      record.reasons.push('associated workflow run unavailable; fail-safe retention')
    if (classification.type === 'build' && keepBuildIds.has(id))
      record.reasons.push('latest successful build for platform and architecture')

    if (classification.type === 'test-report' || classification.type === 'test-evidence') {
      const days =
        classification.type === 'test-report' ? policy.retentionDays.testReport : policy.retentionDays.testEvidence
      if (classification.expired) deletionReason = `test evidence exceeded ${days}-day retention`
      else record.reasons.push(`within ${days}-day retention`)
    } else if (classification.type === 'ci-metrics') {
      if (classification.expired) deletionReason = `CI metrics exceeded ${policy.retentionDays.ciMetrics}-day retention`
      else record.reasons.push(`within ${policy.retentionDays.ciMetrics}-day retention`)
    } else if (classification.type === 'build' && run?.status === 'completed' && !keepBuildIds.has(id)) {
      deletionReason = 'historical build or build from an unsuccessful run'
    }

    const protectedArtifact =
      protectedByOperator ||
      activeRun ||
      classification.type === 'unknown-build' ||
      classification.type === 'unknown' ||
      (classification.type === 'build' && (!run || run.status !== 'completed' || keepBuildIds.has(id)))
    if (protectedArtifact) {
      retained.push(record)
      continue
    }
    if (deletionReason) {
      record.reasons.push(deletionReason)
      deletions.push(record)
    } else retained.push(record)
  }
  return { deletions, retained }
}

export function findDuplicateCaches(caches) {
  const groups = new Map()
  for (const cache of caches) {
    if (typeof cache.version !== 'string' || cache.version.length === 0) continue
    const identity = `${cache.ref}\0${cache.key}\0${cache.version ?? ''}`
    const group = groups.get(identity) ?? []
    group.push(cache)
    groups.set(identity, group)
  }
  const duplicates = []
  for (const group of groups.values()) {
    if (group.length < 2) continue
    group.sort(
      (a, b) =>
        Date.parse(b.last_accessed_at ?? b.lastAccessedAt ?? b.created_at ?? 0) -
        Date.parse(a.last_accessed_at ?? a.lastAccessedAt ?? a.created_at ?? 0)
    )
    duplicates.push(...group.slice(1))
  }
  return duplicates
}

export function findPotentialCacheOverlaps(caches) {
  const groups = new Map()
  const keyPattern = /(?:^|-)\b(linux|windows|macos)(?:-(x64|arm64))?-pnpm-([a-f0-9]{40,})$/i
  for (const cache of caches) {
    if (typeof cache.version !== 'string' || cache.version.length === 0) continue
    const match = keyPattern.exec(cache.key)
    if (!match) continue
    const signature = `${cache.ref}\0${cache.version}\0${match[1].toLowerCase()}\0${match[3].toLowerCase()}`
    const group = groups.get(signature) ?? []
    group.push(cache)
    groups.set(signature, group)
  }
  return [...groups.values()].filter((group) => new Set(group.map((cache) => cache.key)).size > 1)
}

export function planCacheActions(caches, policy, { now = Date.now(), activeRuns = [] } = {}) {
  const usageBytes = caches.reduce((sum, cache) => sum + Number(cache.size_in_bytes ?? cache.sizeInBytes ?? 0), 0)
  const warningBytes = (policy.units.cacheDefaultLimitBytes * policy.units.cacheWarningPercent) / 100
  const duplicates = findDuplicateCaches(caches)
  if (activeRuns.some((run) => ACTIVE_RUN_STATUSES.has(run.status))) {
    return {
      usageBytes,
      warningBytes,
      deletions: [],
      protectedReason: 'active workflow runs; cache deletion paused',
      duplicates
    }
  }
  if (usageBytes < warningBytes) {
    return {
      usageBytes,
      warningBytes,
      deletions: [],
      protectedReason: 'below cache cleanup warning threshold',
      duplicates
    }
  }
  const duplicateIds = new Set(duplicates.map((cache) => String(cache.id)))
  const staleIds = new Set(
    caches
      .filter((cache) => {
        const accessed = cache.last_accessed_at ?? cache.lastAccessedAt ?? cache.created_at
        return now - Date.parse(accessed) >= policy.retentionDays.cacheInactivity * 86_400_000
      })
      .map((cache) => String(cache.id))
  )
  return {
    usageBytes,
    warningBytes,
    deletions: caches.filter((cache) => duplicateIds.has(String(cache.id)) || staleIds.has(String(cache.id))),
    protectedReason: null,
    duplicates
  }
}

export async function withCleanupLock(lockPath, work) {
  await mkdir(dirname(lockPath), { recursive: true })
  let handle
  try {
    handle = await open(lockPath, 'wx')
  } catch (error) {
    if (error.code === 'EEXIST') throw new Error(`Cleanup already in progress (lock: ${lockPath})`)
    throw error
  }
  try {
    await handle.writeFile(JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString() }))
    return await work()
  } finally {
    await handle.close()
    const { unlink } = await import('node:fs/promises')
    await unlink(lockPath).catch(() => {})
  }
}

export async function deleteEligibleResources({ authorized, resources, deleteArtifact, deleteCache, audit }) {
  if (!authorized) return []
  const results = []
  for (const resource of resources) {
    try {
      if (resource.type === 'artifact') await deleteArtifact(resource.id)
      else if (resource.type === 'cache') await deleteCache(resource.id)
      else throw new Error(`Unsupported resource type: ${resource.type}`)
      const result = { ...resource, status: 'deleted' }
      results.push(result)
      await audit({ action: 'deleted', ...result })
    } catch (error) {
      const result = { ...resource, status: 'failed', error: error.message }
      results.push(result)
      await audit({ action: 'delete-failed', ...result })
    }
  }
  return results
}

export async function writeAuditEvent(path, event) {
  await mkdir(dirname(path), { recursive: true })
  await appendFile(path, `${JSON.stringify({ timestamp: new Date().toISOString(), ...event })}\n`, { mode: 0o600 })
}
