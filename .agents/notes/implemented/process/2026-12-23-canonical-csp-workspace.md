# Agent Note: Canonical CSP workspace

Status: implemented

English | [中文](2026-12-23-canonical-csp-workspace.zh.md)

## Problem

Multiple checkouts can obscure which files and branch contain the active CSP work.

## Decision

The owner requires CSP development and Git operations in `/Users/lishuandysun/Documents/Cherry-Studio-Pro`. The root agent instructions record the restrictions on additional workspaces and project artifacts.

## Alternatives considered

Additional clones or worktrees were rejected by the owner because they fragment the active workspace.

## Consequences

Branches share one checkout. Existing work must be preserved when switching branches. Existing external worktrees remain subject to the owner's restrictions and must not be removed by discarding unique data.

## Verification

- Regression — the canonical checkout contains the merged B1.1 tree; `pnpm exec vitest run src/renderer/routes/app/__tests__/legacy-routes.test.ts` passed two tests.
