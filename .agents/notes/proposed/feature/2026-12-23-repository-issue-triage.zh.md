# Agent Note：仓库 Issue 分诊

Status: proposed

[English](2026-12-23-repository-issue-triage.md) | 中文

## 问题

现有 GitHub 自动化会将任务加入定时 AI Batch 队列，但没有提供完整的分诊结果。Type、Scope、Status、Priority 和判断理由需要一致呈现，同时保留人工修改的标签。

## 方案

复用仓库现有标签和 AI Batch 调度器。在 Issue 和 PR 事件发生时确定性分类 Type、Scope 和初始待分诊状态，并将符合条件的开放任务加入持久队列。在现有每日两个批次中，由 GPT-6 Luna 分析 P0–P3 优先级并给出简短理由。只有任务及相关标签未变化时才应用结果；保留人工覆盖，并在任何失败时将任务留在队列中。

## 已考虑的替代方案

新建调度器或另一套分诊标签会重复现有队列和仓库标签基础设施。每个事件立即请求模型会破坏定时批次边界。

## 验收标准

- AC1 — Issue 和 PR 使用现有标签获得确定性的 Type、Scope 和初始 Status。
- AC2 — 符合条件的 Issue 和 PR 加入现有持久 AI Batch 队列，并幂等处理重复事件。
- AC3 — 每个现有定时批次请求 GPT-6 Luna 分析 P0–P3 优先级并给出理由。
- AC4 — 批次结果更新标签时保留人工覆盖和并发变更。
- AC5 — Mock 测试覆盖六种类型、四级优先级、Scope、人工覆盖、重复事件和失败。
- AC6 — 中英文 AI Batch 文档说明已交付行为。

## 风险

GitHub 事件可能与人工标签修改并发。更新前重新读取任务状态，并在快照不一致时保留 pending 状态，可降低丢失变更的风险。
