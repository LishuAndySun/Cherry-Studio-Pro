# Agent Note: Budget Control System

Status: proposed

[English](2026-12-07-budget-control-system.md) | 中文

## 问题

Actions Artifacts、缓存、Runner 用量及由模型 API 驱动的自动化需要统一、可审计的政策和安全清理流程。仓库级 API 不会公开账户账单或预算状态，因此用量报告不能暗示这些信息已从该 API 核实。

## 提案

在版本控制的 JSON 政策中统一定义阈值、保留期、Runner 政策以及翻译服务与模型。复用现有 CI Performance 工作流生成报告；只有在现有 Nightly Build 工作流中明确选择手动清理选项后才执行删除。必须先完整、成功地获取资源清单，才能按单个资源 ID 删除。保护运行中的 Workflow、当前测试证据、各平台及架构最新成功生成的 Build、用途不明的 Artifact 和所有 Release Assets。GitHub Free 计划额度作为上限；账户数据或自定义限制无法读取时标为未知。

翻译 Provider 与模型选择由 Translation Agent 负责。Budget Control 提供与 Provider 无关的调用次数、回退次数、Token 用量和报告费用字段，不选择模型，也不修改翻译 Workflow。

## 考虑过的替代方案

- 按计划自动删除旧资源：不采用，因为无人值守的计划任务不构成明确的删除授权。
- 删除用途不明或旧格式、无法分类的 Artifact：不采用，因为仅凭列表元数据无法判断其中测试证据的价值。
- 根据仓库 API 推断缓存限额或账户账单：不采用，因为这些字段不可用或受权限限制。
- 新建独立的周期性报告 Workflow：不采用，因为现有 CI Performance 工作流已在 CI 结束后运行。
- 由 Budget Control 决定翻译 Workflow 或模型：不采用，因为翻译行为由 Translation Agent 负责；本系统只提供通用成本遥测字段。

## 验收标准

- AC1 — 单一机器可读政策定义 Artifact 阈值、保留期、缓存额度处理、Runner 审批和翻译模型规则。（验证：政策测试；负责人：预算控制维护者）
- AC2 — 报告分页盘点 Artifacts、Workflow runs 和缓存，提供风险与删除计划，并在读取不完整或权限失败时停止。（验证：API fixture 测试；负责人：预算控制 CLI）
- AC3 — 清理默认只预览，必须明确授权；保护活跃及用途不明的资源；串行化并发运行；按单个 ID 删除；验证删除结果并记录审计日志。（验证：单元测试与 Workflow 审查；负责人：预算控制 CLI）
- AC4 — 测试报告和证据保留七天，CI 指标保留三天，各平台及架构保留最新成功生成的 Build。（验证：Workflow fixture 与规划器测试；负责人：CI 维护者）
- AC5 — AI 成本报告提供与 Provider 无关的调用次数、回退次数、Token 和报告费用字段，且不接管翻译 Workflow。（验证：报告 schema 测试；负责人：预算控制 CLI）
- AC6 — 保持现有必需 CI 门禁，复用已有工作流生成报告，不新增未经批准的付费或大型 Runner。（验证：Workflow 审查；负责人：CI 维护者）
- AC7 — 文档区分已测得的仓库资源用量与尚未核实的账户账单及自定义缓存限额。（验证：文档审查；负责人：预算控制维护者）

## 风险

GitHub Free 的 Artifact 存储与 Packages 共用额度，因此仅凭仓库 Artifact 字节数无法得到账户剩余额度。审计时仓库缓存限额接口返回 HTTP 402；文档中的 10 GB 默认值不能证明该仓库没有自定义限额。旧测试证据超过七天后符合清理条件，除非操作人员固定其 Artifact ID。最新 Build 规则依赖 Artifact 名称包含平台与架构；旧名称会在到期前受到保护。已完成上传的 Build Artifact 即使其后的测试任务导致整个 Workflow 失败，仍可作为有效 Build 保留。现有 Claude/Pre Release Anthropic 工作流与 Pro Bot 冒烟测试没有共享的累计 Provider 预算；Pro Bot 当前的年度预算值仅供参考。CherryIN Free 模型的可用性和速率限制由服务商决定。账户账单与预算状态需在 GitHub Billing 中另行审计。
