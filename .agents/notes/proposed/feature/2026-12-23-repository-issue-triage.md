# Agent Note: Repository Issue Triage

Status: proposed

English | [中文](2026-12-23-repository-issue-triage.zh.md)

## Problem

The existing GitHub automation queues work for scheduled AI Batch analysis but does not provide an end-to-end triage result. Type, scope, status, priority and rationale must be represented consistently while preserving labels edited by humans.

## Proposal

Reuse existing repository labels and the current AI Batch scheduler. Classify type, scope and initial triage status deterministically on issue and PR events, then add eligible open tasks to the durable queue. At the existing two daily batch times, GPT-6 Luna analyzes queued tasks for P0–P3 priority and a concise reason. Apply results only when the task and relevant labels remain unchanged; preserve manual overrides and queue items on all failures.

## Alternatives considered

A new scheduler or a second set of triage labels would duplicate existing queue and repository label infrastructure. Immediate per-event model requests would violate the scheduled batch boundary.

## Acceptance criteria

- AC1 — Issues and PRs receive deterministic type, scope, and initial status using existing labels (verification: unit).
- AC2 — Eligible issues and PRs enter the existing durable AI Batch queue, with duplicate events idempotent (verification: unit).
- AC3 — Each existing scheduled batch requests GPT-6 Luna analysis with P0–P3 priority and a reason (verification: unit).
- AC4 — Batch results update labels without replacing manual overrides or concurrent changes (verification: unit).
- AC5 — Six types, four priorities, scope, manual overrides, duplicate events, and failures have mock coverage (verification: unit).
- AC6 — English and Chinese AI Batch documentation describe the shipped behavior (verification: docs gate).

## Risks

GitHub events can race with human label edits. Re-reading task state before updates and retaining pending state when snapshots differ limits lost changes.
