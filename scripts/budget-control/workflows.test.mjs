import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const read = (path) => readFile(new URL(`../../${path}`, import.meta.url), 'utf8')

await test('Nightly cleanup is manually opt-in, scoped, serialized, and supports protected Artifact IDs', async () => {
  const workflow = await read('.github/workflows/maintenance.yml')
  assert.match(workflow, /cleanup_artifacts:[\s\S]*?default: false[\s\S]*?type: boolean/)
  assert.match(workflow, /inputs\.cleanup_artifacts && github\.repository == 'LishuAndySun\/Cherry-Studio-Pro'/)
  assert.match(workflow, /group: budget-control-\$\{\{ github\.repository \}\}[\s\S]*?cancel-in-progress: false/)
  assert.match(workflow, /BUDGET_CONTROL_PROTECTED_ARTIFACT_IDS: \$\{\{ inputs\.protect_artifact_ids \}\}/)
  assert.match(workflow, /cli\.mjs report --repo LishuAndySun\/Cherry-Studio-Pro --delete/)
  assert.match(workflow, /actions: write/)
})

await test('CI required gate and existing duplicate-run cancellation policy remain intact', async () => {
  const workflow = await read('.github/workflows/ci.yml')
  assert.match(
    workflow,
    /cancel-in-progress: \$\{\{ github\.event_name == 'pull_request' \|\| github\.event_name == 'workflow_dispatch' \}\}/
  )
  assert.match(workflow, /jobs:/)
  assert.match(workflow, /name: \$\{\{ github\.event_name == 'pull_request' && 'CI Gate'/)
  assert.match(workflow, /needs: \[changes, basic-checks, general-test, render-test\]/)
  assert.doesNotMatch(workflow, /continue-on-error: true/)
})

await test('reporting reuses CI Performance and workflow retention matches the policy', async () => {
  const metrics = await read('.github/workflows/maintenance.yml')
  const e2e = await read('.github/workflows/desktop-qa.yml')
  const qa = e2e.slice(e2e.indexOf('  qa-test:'))
  assert.match(metrics, /workflow_run:[\s\S]*?workflows: \[CI\]/)
  assert.match(metrics, /scripts\/budget-control\/cli\.mjs report --repo LishuAndySun\/Cherry-Studio-Pro/)
  assert.match(metrics, /retention-days: 3/)
  assert.match(
    e2e,
    /name: e2e-build-\$\{\{ matrix\.platform \}\}-\$\{\{ steps\.build-identity\.outputs\.architecture \}\}/
  )
  assert.match(e2e, /retention-days: 90/)
  assert.equal((e2e.slice(0, e2e.indexOf('  qa-resolve:')).match(/retention-days: 7/g) ?? []).length, 3)
  assert.match(qa, /retention-days: 7/)
})
