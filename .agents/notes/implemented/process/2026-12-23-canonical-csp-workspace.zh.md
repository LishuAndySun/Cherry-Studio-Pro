# Agent Note: CSP 唯一规范工作区

Status: implemented

[English](2026-12-23-canonical-csp-workspace.md) | 中文

## Problem

多个检出目录可能使当前 CSP 工作所在的文件和分支难以辨认。

## Decision

项目所有者要求在 `/Users/lishuandysun/Documents/Cherry-Studio-Pro` 中执行 CSP 开发和 Git 操作。根目录 agent 指令记录了对额外工作区和项目产物的限制。

## Alternatives considered

项目所有者拒绝使用额外克隆或 worktree，因为它们会分散当前工作区。

## Consequences

各分支共享一个检出目录。切换分支时必须保留现有工作。现有外部 worktree 仍受项目所有者的限制约束，不得通过丢弃独有数据来移除。

## Verification

- Regression — 规范检出目录包含已合并的 B1.1 文件树；`pnpm exec vitest run src/renderer/routes/app/__tests__/legacy-routes.test.ts` 的两个测试通过。
