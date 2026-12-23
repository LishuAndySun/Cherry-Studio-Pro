# 仓库 AI 批处理

English | [中文](README.md)

唯一的模型凭证只提供给 [ai-batch.yml](../../.github/workflows/ai-batch.yml) 中的定时任务。只有 `AI_CI_ENABLED=true` 时 AI 自动化才会启用。CI 和桌面 QA 不需要该密钥。

新建或编辑 Issue 和 PR 时，系统会在本地按确定性规则分类，不调用 AI。翻译措辞会添加 `ai:translate`；堆栈跟踪、崩溃、竞态、安全漏洞和架构问题等复杂技术信号会添加 `ai:advanced`；其他任务默认添加 `ai:pending`（Primary）。可手动给任何开放 Issue 或 PR 添加 `ai:pending` 以提交队列，也可用它覆盖自动分类。已有标签不会重复添加，手动 pending 会保留。队列由 GitHub Labels 保存，可跨 Runner 重启。最早的五项任务共用一个 JSON 请求。PR Review 最多包含 20 个文件和 12,000 个补丁字符。答复和用量作为数据写入 Job Summary。若任务在处理期间变化、验证失败或 Summary 无法写入，任务会继续保持 pending。

UTC 定时为 23:00 和 13:00（日本时间次日 08:00 和 22:00）。只有 main 上与对应日本时间小时匹配的首次定时运行可以发送。超出小时的延迟运行会安全失败。每个非空批次先创建一个指向工作流提交的持久标签 `refs/tags/ai-ci-reservations/YYYY-MM-DD-HHMM`。每天两个可能的标签就是请求计数器，不得删除或移动。重复、权限错误、超时或结果不明确的预留都不能授权请求。Provider 失败会消耗该时段额度。没有重试、重定向、补跑或备用 Provider。

`ai-batch.yml` 是仓库自动化中唯一调用模型 API 的工作流。Pro Bot 维护操作只验证 GitHub App 身份与仓库读取权限；CI 和桌面 QA 不调用模型。预留键使用日本日历日期，因此 08:00 与 22:00 时段独立，延迟运行不会滚入下一个小时或日期。调度器与 `ci.yml` 分离；普通 CI 按现有触发器运行，不等待 AI 批处理。

配置模型为 `openai/gpt-6-luna`。唯一接受的 Provider 是 `openai`，且 `AI_CI_FALLBACK_ENABLED` 必须为 false。修改配额变量不能提高每天两次的上限。`OPENAI_API_KEY` 只能作为 Actions Secret 使用。仓库不会估算货币成本。

离线检查：`node --test scripts/ai-ci/*.test.mjs .github/scripts/pro-bot-provider-client.test.mjs`。
