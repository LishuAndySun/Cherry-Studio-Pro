#!/usr/bin/env node
import { appendFile, mkdir, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { resolve, dirname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import {
  deleteEligibleResources,
  findPotentialCacheOverlaps,
  planArtifactActions,
  planCacheActions,
  withCleanupLock,
  writeAuditEvent
} from './core.mjs'
import { createGitHubClient } from './github-api.mjs'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const policy = JSON.parse(await readFile(resolve(root, '.github/budget-control/policy.json'), 'utf8'))

function parseArgs(argv) {
  const args = {
    command: argv[0] ?? 'report',
    repo: null,
    delete: false,
    kind: 'all',
    format: 'markdown',
    protectedIds: []
  }
  for (let index = 1; index < argv.length; index += 1) {
    const item = argv[index]
    if (item === '--repo') args.repo = argv[++index]
    else if (item === '--delete') args.delete = true
    else if (item === '--kind') args.kind = argv[++index]
    else if (item === '--format') args.format = argv[++index]
    else if (item === '--protect-artifact-id') args.protectedIds.push(argv[++index])
    else if (item === '--help' || item === '-h') args.help = true
    else throw new Error(`Unknown argument: ${item}`)
  }
  return args
}

function humanBytes(bytes) {
  if (bytes < 1_000_000) return `${(bytes / 1_000_000).toFixed(2)} MB`
  return `${(bytes / 1_000_000_000).toFixed(2)} GB`
}

function formatReport(report) {
  const rows = [
    '# Budget Control Report',
    '',
    `Repository: ${report.repository}`,
    `Generated: ${report.generatedAt}`,
    '',
    '## Artifacts',
    '',
    `- Inventory: ${report.artifacts.count} artifacts, ${humanBytes(report.artifacts.bytes)} gross stored size.`,
    `- Warning threshold: ${humanBytes(policy.units.artifactWarningBytes)}; management target: 400 MiB; GitHub Free quota: ${humanBytes(policy.units.artifactPlanQuotaBytes)}, shared with Packages (package-side usage is not exposed here).`,
    `- Planned removals: ${report.artifacts.plannedDeletionCount} (${humanBytes(report.artifacts.plannedDeletionBytes)}); retained/protected: ${report.artifacts.retainedCount}.`,
    ...report.artifacts.plannedDeletions.map(
      (item) =>
        `  - Artifact ${item.id} \`${item.name}\` (${humanBytes(item.size)}, created ${item.createdAt}, expires ${item.expiresAt}, run ${item.workflowRunId}/${item.workflowRunStatus}/${item.workflowRunConclusion ?? 'unknown'}): ${item.reasons.join('; ')}.`
    ),
    '',
    '## Actions cache',
    '',
    `- Inventory: ${report.caches.count} caches, ${humanBytes(report.caches.bytes)}.`,
    `- Management limit: ${humanBytes(policy.units.cacheDefaultLimitBytes)} default per repository; custom limit: ${report.caches.customLimitStatus}.`,
    `- Planned removals: ${report.caches.plannedDeletionCount} (${humanBytes(report.caches.plannedDeletionBytes)}).`,
    `- Potential same-lockfile cache key overlaps: ${report.caches.potentialOverlaps.length} entries; review only, never removed as exact duplicates.`,
    `- Cleanup status: ${report.caches.protectedReason ?? 'eligible stale or duplicate entries require explicit authorization'}.`,
    ...report.caches.plannedDeletions.map(
      (item) => `  - Cache ${item.id} \`${item.name}\` (${humanBytes(item.size)}).`
    ),
    '',
    '## Risks and billing',
    '',
    `- Artifact warning active: ${report.risks.artifactWarning}; plan ceiling reached: ${report.risks.artifactAtPlanCeiling}.`,
    `- Cache warning active: ${report.risks.cacheWarning}; configured custom cache limit verified: ${!report.risks.customCacheLimitUnverified}.`,
    `- Package usage shared with Artifact storage verified: ${!report.risks.artifactPackageUsageUnverified}.`,
    '- Gross/net billing, budget thresholds, and block state are account-level values unavailable from the repository Actions API.',
    '',
    '## AI policy and spend visibility',
    '',
    `- DeepSeek application usage policy: ${report.ai.policy.deepseek}; other paid models: ${report.ai.policy.otherPaidModels}.`,
    `- Calls: ${report.ai.requestCount ?? 'unknown'}; fallbacks: ${report.ai.fallbackAttempts ?? 'unknown'}; paid fallbacks: ${report.ai.paidFallbackAttempts ?? 'unknown'}; provider-reported cost: ${report.ai.providerReportedCostUsd ?? 'unknown'}.`,
    `- AI telemetry source: ${report.ai.source}; provider-side usage is not exposed by the repository Actions API.`,
    '',
    '## Execution',
    '',
    report.deleteAuthorized
      ? `- Explicit deletion authorization supplied; results: ${report.deletionResults.length}; verified space release: ${humanBytes(report.verifiedReleasedBytes)}${report.verificationError ? `; verification failed: ${report.verificationError}` : ''}.`
      : '- Dry run only; no remote resources were changed.',
    ...report.deletionResults.map(
      (item) => `  - ${item.status}: ${item.type} ${item.id} \`${item.name}\`${item.error ? ` (${item.error})` : ''}.`
    ),
    ''
  ]
  return rows.join('\n')
}

export function formatOutput(report, format) {
  return format === 'json' ? `${JSON.stringify(report, null, 2)}\n` : `${formatReport(report)}\n`
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (args.help) {
    process.stdout.write(
      'Usage: node scripts/budget-control/cli.mjs report --repo LishuAndySun/Cherry-Studio-Pro [--kind all|artifacts|caches] [--format markdown|json] [--protect-artifact-id ID] [--delete]\n'
    )
    return
  }
  if (args.command !== 'report') throw new Error('Supported command: report')
  if (args.repo !== policy.repository) throw new Error(`Explicit --repo ${policy.repository} is required`)
  if (!['all', 'artifacts', 'caches'].includes(args.kind)) throw new Error('--kind must be all, artifacts, or caches')
  if (!['markdown', 'json'].includes(args.format)) throw new Error('--format must be markdown or json')
  const environmentProtectedIds = (process.env.BUDGET_CONTROL_PROTECTED_ARTIFACT_IDS ?? '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean)
  if (environmentProtectedIds.some((id) => !/^\d+$/.test(id)))
    throw new Error('BUDGET_CONTROL_PROTECTED_ARTIFACT_IDS must contain comma-separated numeric Artifact IDs')
  args.protectedIds.push(...environmentProtectedIds)
  if (args.protectedIds.some((id) => !/^\d+$/.test(String(id))))
    throw new Error('--protect-artifact-id requires a numeric Artifact ID')

  const token = process.env.GH_TOKEN ?? process.env.GITHUB_TOKEN
  const client = createGitHubClient({ repo: args.repo, token })
  // Inventory reads complete before any plan can be applied. Any permission or API error aborts safely.
  let artifacts
  let runs
  let caches
  let cacheUsage
  try {
    ;[artifacts, runs, caches, cacheUsage] = await Promise.all([
      args.kind === 'caches' ? Promise.resolve([]) : client.artifacts(),
      client.runs(),
      args.kind === 'artifacts' ? Promise.resolve([]) : client.caches(),
      args.kind === 'artifacts' ? Promise.resolve(null) : client.cacheUsage()
    ])
  } catch (error) {
    const path = process.env.BUDGET_CONTROL_AUDIT_PATH ?? resolve(root, '.context/budget-control/audit.jsonl')
    await writeAuditEvent(path, { action: 'inventory-failed', repository: args.repo, error: error.message })
    throw error
  }

  const artifactPlan = planArtifactActions(artifacts, runs, policy, { protectedIds: args.protectedIds })
  const cachePlan = planCacheActions(caches, policy, { activeRuns: runs })
  const toArtifactRecord = ({ artifact, classification, run, reasons }) => ({
    id: artifact.id,
    name: artifact.name,
    size: Number(artifact.size_in_bytes ?? 0),
    createdAt: artifact.created_at ?? null,
    expiresAt: artifact.expires_at ?? null,
    workflowRunId: artifact.workflow_run?.id ?? artifact.workflow_run_id ?? null,
    workflowRunStatus: run?.status ?? 'unknown',
    workflowRunConclusion: run?.conclusion ?? null,
    type: classification.type,
    platformArchitecture: classification.group ?? null,
    reasons
  })
  const artifactInventory = [...artifactPlan.deletions, ...artifactPlan.retained]
    .map(toArtifactRecord)
    .sort((a, b) => Date.parse(b.createdAt ?? 0) - Date.parse(a.createdAt ?? 0))
  const selected = [
    ...(args.kind !== 'caches'
      ? artifactPlan.deletions.map(({ artifact, reasons }) => ({
          type: 'artifact',
          id: artifact.id,
          name: artifact.name,
          size: artifact.size_in_bytes,
          reasons
        }))
      : []),
    ...(args.kind !== 'artifacts'
      ? cachePlan.deletions.map((cache) => ({
          type: 'cache',
          id: cache.id,
          name: cache.key,
          size: cache.size_in_bytes ?? cache.sizeInBytes
        }))
      : [])
  ]
  const auditPath = process.env.BUDGET_CONTROL_AUDIT_PATH ?? resolve(root, '.context/budget-control/audit.jsonl')
  const beforeBytes = selected.reduce((total, item) => total + Number(item.size ?? 0), 0)
  let deletionResults = []

  const execute = async () => {
    const baseEvent = {
      repository: args.repo,
      artifactCount: artifacts.length,
      artifactBytes: artifacts.reduce((sum, item) => sum + Number(item.size_in_bytes ?? 0), 0),
      cacheCount: caches.length,
      cacheBytes: Number(cacheUsage?.active_caches_size_in_bytes ?? cachePlan.usageBytes)
    }
    await writeAuditEvent(auditPath, {
      action: args.delete ? 'cleanup-start' : 'report',
      ...baseEvent,
      planned: selected
    })
    deletionResults = await deleteEligibleResources({
      authorized: args.delete,
      resources: selected,
      deleteArtifact: client.deleteArtifact,
      deleteCache: client.deleteCache,
      audit: (event) => writeAuditEvent(auditPath, { repository: args.repo, ...event })
    })
    let verifiedReleasedBytes = 0
    let verificationError = null
    if (args.delete) {
      try {
        const remainingArtifacts = args.kind === 'caches' ? [] : await client.artifacts()
        const remainingCaches = args.kind === 'artifacts' ? [] : await client.caches()
        const remainingIds = new Set([
          ...remainingArtifacts.map((item) => `artifact:${item.id}`),
          ...remainingCaches.map((item) => `cache:${item.id}`)
        ])
        verifiedReleasedBytes = selected
          .filter((item) => !remainingIds.has(`${item.type}:${item.id}`))
          .reduce((sum, item) => sum + Number(item.size ?? 0), 0)
        await writeAuditEvent(auditPath, {
          action: 'cleanup-verified',
          repository: args.repo,
          verifiedReleasedBytes,
          selectedCount: selected.length
        })
      } catch (error) {
        verificationError = error.message
        await writeAuditEvent(auditPath, {
          action: 'cleanup-verification-failed',
          repository: args.repo,
          error: verificationError,
          deletionResults
        })
      }
    }

    const report = {
      repository: args.repo,
      generatedAt: new Date().toISOString(),
      deleteAuthorized: args.delete,
      verifiedReleasedBytes,
      verificationError,
      artifacts: {
        count: artifacts.length,
        bytes: artifacts.reduce((sum, item) => sum + Number(item.size_in_bytes ?? 0), 0),
        plannedDeletionCount: args.kind === 'caches' ? 0 : artifactPlan.deletions.length,
        plannedDeletionBytes:
          args.kind === 'caches'
            ? 0
            : artifactPlan.deletions.reduce((sum, item) => sum + Number(item.artifact.size_in_bytes ?? 0), 0),
        plannedDeletions: args.kind === 'caches' ? [] : artifactPlan.deletions.map(toArtifactRecord),
        retainedCount: args.kind === 'caches' ? 0 : artifactPlan.retained.length,
        retainedFiles: args.kind === 'caches' ? [] : artifactPlan.retained.map(toArtifactRecord),
        inventory: args.kind === 'caches' ? [] : artifactInventory
      },
      caches: {
        count: caches.length,
        bytes: Number(cacheUsage?.active_caches_size_in_bytes ?? cachePlan.usageBytes),
        plannedDeletionCount: args.kind === 'artifacts' ? 0 : cachePlan.deletions.length,
        plannedDeletionBytes:
          args.kind === 'artifacts'
            ? 0
            : cachePlan.deletions.reduce((sum, item) => sum + Number(item.size_in_bytes ?? item.sizeInBytes ?? 0), 0),
        plannedDeletions:
          args.kind === 'artifacts'
            ? []
            : cachePlan.deletions.map((cache) => ({
                id: cache.id,
                name: cache.key,
                size: cache.size_in_bytes ?? cache.sizeInBytes
              })),
        duplicateCandidates:
          args.kind === 'artifacts'
            ? []
            : cachePlan.duplicates.map((cache) => ({
                id: cache.id,
                ref: cache.ref,
                key: cache.key,
                size: cache.size_in_bytes ?? cache.sizeInBytes
              })),
        potentialOverlaps:
          args.kind === 'artifacts'
            ? []
            : findPotentialCacheOverlaps(caches).flatMap((group) =>
                group.map((cache) => ({
                  id: cache.id,
                  ref: cache.ref,
                  key: cache.key,
                  version: cache.version,
                  size: cache.size_in_bytes ?? cache.sizeInBytes,
                  reviewRequired: true
                }))
              ),
        inventory:
          args.kind === 'artifacts'
            ? []
            : caches.map((cache) => ({
                id: cache.id,
                key: cache.key,
                ref: cache.ref,
                version: cache.version ?? null,
                size: Number(cache.size_in_bytes ?? cache.sizeInBytes ?? 0),
                createdAt: cache.created_at ?? cache.createdAt ?? null,
                lastAccessedAt: cache.last_accessed_at ?? cache.lastAccessedAt ?? null
              })),
        customLimitStatus: 'unverified; repository limit endpoint returned HTTP 402 during audit',
        protectedReason: cachePlan.protectedReason
      },
      billing: {
        gross: 'UNKNOWN',
        net: 'UNKNOWN',
        budgetThreshold: 'UNKNOWN',
        blocked: 'UNKNOWN',
        source: 'not exposed by repository Actions API'
      },
      ai: {
        policy: policy.aiUsage,
        requestCount: 'UNKNOWN',
        fallbackAttempts: 'UNKNOWN',
        paidFallbackAttempts: 'UNKNOWN',
        inputTokens: 'UNKNOWN',
        outputTokens: 'UNKNOWN',
        providerReportedCostUsd: 'UNKNOWN',
        source: 'provider-specific telemetry not connected; repository Actions API does not expose provider usage'
      },
      risks: {
        artifactWarning:
          artifacts.reduce((sum, item) => sum + Number(item.size_in_bytes ?? 0), 0) >=
          policy.units.artifactWarningBytes,
        artifactAtPlanCeiling:
          artifacts.reduce((sum, item) => sum + Number(item.size_in_bytes ?? 0), 0) >=
          policy.units.artifactPlanQuotaBytes,
        cacheWarning:
          Number(cacheUsage?.active_caches_size_in_bytes ?? cachePlan.usageBytes) >=
          (policy.units.cacheDefaultLimitBytes * policy.units.cacheWarningPercent) / 100,
        customCacheLimitUnverified: true,
        artifactPackageUsageUnverified: true
      },
      deletionResults
    }
    const markdown = formatReport(report)
    process.stdout.write(formatOutput(report, args.format))
    if (process.env.GITHUB_STEP_SUMMARY) {
      await mkdir(dirname(process.env.GITHUB_STEP_SUMMARY), { recursive: true })
      await appendFile(process.env.GITHUB_STEP_SUMMARY, `${markdown}\n`)
    }
    if (args.delete && deletionResults.some((item) => item.status === 'failed')) process.exitCode = 1
    if (args.delete && (verificationError || verifiedReleasedBytes < beforeBytes)) {
      process.stderr.write(
        `Verification pending or incomplete: planned ${beforeBytes} bytes, verified ${verifiedReleasedBytes} bytes released.\n`
      )
      process.exitCode = 1
    }
  }

  if (args.delete) {
    await withCleanupLock(
      process.env.BUDGET_CONTROL_LOCK_PATH ?? resolve(tmpdir(), 'cherry-studio-budget-control.lock'),
      execute
    )
  } else {
    await execute()
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((error) => {
    process.stderr.write(`Budget Control failed closed: ${error.message}\n`)
    process.exitCode = 1
  })
}
