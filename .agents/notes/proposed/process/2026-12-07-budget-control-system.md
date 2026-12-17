# Agent Note: Budget Control System

Status: proposed

English | [中文](2026-12-07-budget-control-system.zh.md)

## Problem

Actions Artifacts, caches, runner usage, and provider-backed automation need one auditable policy and a fail-safe cleanup path. Repository-level APIs do not expose account billing or Budget state, and a resource report must not imply otherwise.

## Proposal

Keep thresholds, retention, runner policy, and translator provider/model in a versioned JSON policy. Reuse the existing CI Performance workflow for reports and expose cleanup through the existing Nightly Build workflow only after an explicit manual input. Inventory must finish successfully and completely before an individual resource ID can be deleted. Workflows in progress, current test evidence, the latest successful Build per platform/architecture, ambiguous Artifact purposes, and Release Assets stay protected. GitHub Free plan quotas remain the ceiling; unavailable account or custom-limit data is marked unknown.

Keep provider-specific translation behavior under the Translation Agent's ownership. Budget Control exposes provider-neutral counters for requests, fallbacks, token usage, and reported cost without selecting a model or changing the translator workflow.

## Alternatives considered

- Delete old resources on a schedule: rejected because an unattended schedule is not an explicit deletion authorization.
- Delete unknown or legacy unclassified Artifacts: rejected because their evidence value cannot be established from listing metadata.
- Infer cache limits or account Billing from repository APIs: rejected because those fields are unavailable or permission-gated.
- Add a separate periodic reporting workflow: rejected because the existing CI Performance workflow already runs after CI completion.
- Make Budget Control own translation workflow/model selection: rejected because the Translation Agent owns translation behavior; this system only defines provider-neutral cost telemetry.

## Acceptance criteria

- AC1 — A single machine-readable policy defines Artifact thresholds, retention, cache quota handling, runner approval, and translation model rules. (verification: policy tests; owner: budget-control maintainers)
- AC2 — Reports inventory paginated Artifacts, workflow runs, and caches, expose risk and deletion plans, and fail closed on incomplete reads or permission errors. (verification: API fixture tests; owner: budget-control CLI)
- AC3 — The cleanup path is dry-run by default, requires explicit authorization, protects active and ambiguous resources, serializes concurrent runs, deletes individual IDs, verifies removal, and records an audit log. (verification: unit tests and workflow review; owner: budget-control CLI)
- AC4 — Test reports/evidence retain seven days, CI metrics retain three days, and the latest successful Build is retained per platform and architecture. (verification: workflow fixtures and planner tests; owner: CI maintainers)
- AC5 — AI cost reports expose provider-neutral request, fallback, token, and reported-cost fields without taking ownership of translation workflow behavior. (verification: report schema tests; owner: budget-control CLI)
- AC6 — Existing required CI gates remain intact, reports reuse an existing workflow, and no unapproved paid or larger runner is introduced. (verification: workflow review; owner: CI maintainers)
- AC7 — Documentation distinguishes measured repository usage from unverified account Billing and custom cache limits. (verification: documentation review; owner: budget-control maintainers)

## Risks

GitHub Free Artifact storage is shared with Packages, so repository Artifact bytes alone cannot establish remaining account allowance. The repository cache limit endpoint returned HTTP 402 during the audit; the documented 10 GB default is not proof of a custom configured limit. Old test evidence becomes eligible after its seven-day retention unless an operator pins its Artifact ID. The latest-build policy depends on Artifact names carrying platform and architecture; legacy names remain protected until expiration. A completed Build Artifact upload remains eligible as the latest valid build even if a later test job makes the overall Workflow fail. Existing Anthropic-backed Claude/Pre Release workflows and the Pro Bot smoke test are not governed by a shared cumulative provider budget; Pro Bot's current annual budget values are informational only. The CherryIN free model's availability and rate limits remain provider-controlled. Account billing and budget state must be audited separately in GitHub Billing.
