# Budget Control System

This folder contains the repository-scoped Actions resource report and cleanup planner. Its policy source is [`policy.json`](../../.github/budget-control/policy.json); the CLI only accepts the configured Fork repository.

## Report and cleanup

Run a read-only Markdown report:

```sh
node scripts/budget-control/cli.mjs report --repo LishuAndySun/Cherry-Studio-Pro
```

Use `--format json` for machine-readable inventories and cleanup plans. Use `--protect-artifact-id ID` once per Artifact that a human or external process is actively downloading. Unknown Artifact purposes, legacy builds without a verifiable architecture, active Workflow outputs, and the latest successful Build Artifact upload for each platform/architecture are kept. An E2E run may fail later in its test jobs while its already uploaded Build remains a valid build output. Test reports and evidence remain eligible through the configured seven-day retention; CI metrics use three days.

Reports are dry runs. The CLI requires `--delete` before it sends any DELETE request. In GitHub Actions, this flag is wired only to the manual Nightly Build dispatch input `cleanup_artifacts: true`; scheduled runs never delete. An optional `protect_artifact_ids` dispatch value pins files under active download or investigation. The cleanup job has Actions write permission only when that opt-in job runs and GitHub Actions concurrency prevents parallel cleanup jobs. It obtains complete paginated inventories before planning, deletes individual IDs, verifies the resulting inventory, and writes JSON Lines audit events under `.context/budget-control/audit.jsonl` with restrictive local file permissions. In Actions, the report and deletion results are also written to the retained workflow run summary and logs. A process lock prevents concurrent local cleanup. A read, pagination, or permission failure aborts before deletion.

The CLI touches only Actions Artifacts and Actions caches through their repository REST endpoints. It does not enumerate Release Assets or modify workflow runs, logs, branches, code, Secrets, rulesets, or billing settings. Pass explicit Artifact IDs to protect evidence whose download or investigation is in progress.

## Storage policy

- Warn and target 400 MiB of gross Artifact storage. The GitHub Free plan lists 500 MB shared by Actions Artifacts and Packages. Since this account-level Package usage is not available through the repository Actions API, reports show the documented quota and flag the shared-usage limitation; they do not claim an exact remaining allowance.
- The GitHub Free default Actions cache limit is 10 GB per repository. The tool inventories cache IDs, sizes, keys, refs, versions, creation and last-access times. It identifies duplicates only when `ref`, `key`, and cache `version` all match. It proposes stale or duplicate cache deletion only at or above 80% of the documented default and pauses all cache deletion while any Workflow is active.
- Keys with the same branch, cache version, operating system, and pnpm lockfile hash but different prefixes are reported as possible overlaps for review; they are never deleted as exact duplicates automatically.
- GitHub may configure cache limits beyond the documented default when account eligibility allows it. The cache usage API returned the current usage, while the repository limit endpoint returned HTTP 402 during the audit; the configured custom limit remains unverified. The planner does not infer a larger limit.
- These byte thresholds use decimal plan quotas (MB/GB) and binary warning targets (MiB). GitHub's public documentation is linked in the machine-readable policy.

## CI and AI policy

The existing CI workflow already cancels redundant pull request and manual runs and computes affected validation scope. Its required gate is unchanged. The existing CI Performance `workflow_run` process carries the Actions resource summary, avoiding a separate polling workflow. Standard hosted runners are the only new runner policy; existing self-hosted signing labels are pre-existing and require owner review before any paid or larger runner is added.

Provider availability and spending policy are separate. Model Switch v0.1 permits OpenAI Luna only when explicitly enabled, keeps DeepSeek disabled pending approval, and excludes Claude. Luna spending limits are delegated to the OpenAI API platform; this repository adds no local monetary or daily request quota. The report schema supports request counts, fallback counts, token totals, and provider-reported cost without binding these fields to a specific provider or workflow. JSON reports mark unavailable AI usage and billing values as `UNKNOWN` until provider telemetry or account billing data is connected; repository Actions APIs do not expose those values.

Other existing AI workflows are separate cost surfaces. The Claude workflow can run on trusted same-repository pull request events and explicit `@claude review`/manual requests; its `ANTHROPIC_MODEL` and API Secret values were not inspected. Pre Release and nightly repair also reference Anthropic, while nightly repair is guarded to the upstream repository. Pro Bot's CherryIN smoke test is manual; its annual budget values are informational in the current implementation, which has no cumulative spend ledger or annual cap. These workflows need provider-side billing review before they can be represented as an enforceable shared budget.

## Report limits

Repository Actions APIs expose Artifact and cache inventory, but not account-level gross/net billing, budget thresholds, or the budget block state. The report represents those fields as unavailable rather than estimating them. Current live Artifact inventory was intentionally not queried while a test-report download was in progress.
