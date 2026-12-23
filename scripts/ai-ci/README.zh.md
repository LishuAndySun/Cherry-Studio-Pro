# 仓库 AI Batch

唯一的模型凭据由定时任务从 [ai-batch.yml](../../.github/workflows/ai-batch.yml) 注入。只有 `AI_CI_ENABLED=true` 时才启用 AI 自动化。CI 和桌面 QA 不需要该密钥。

Issue 和 PR 在打开、编辑及重新打开时会确定性地添加 `type:*`、`scope:*` 和初始 `status:triage` 标签。分类器复用仓库现有标签，不会替换同一类别中已有的标签。翻译相关内容获得 `ai:translate`；复杂技术信号获得 `ai:advanced`；其他任务获得 `ai:pending`。符合条件的开放 Issue 和 PR 都会进入持久队列。也可以手动添加 `ai:pending` 来提交或重新提交任务。

最早的五项任务共用一次 JSON 请求。Primary 分析会返回类型、P0–P3 优先级、范围和优先级理由。Priority 标签使用 `priority:p0` 至 `priority:p3`；Type、Scope 和 Status 标签使用 `type:bug`、`scope:pro`、`status:triage` 这类无空格格式。模型返回的 `task` 和 `question` 会映射到仓库已定义的 Type 标签。只有任务快照仍一致且对应字段没有人工设置的标签时，结果才会更新标签。已有人工 Type、Scope、Priority 或 Status 标签会被保留。失败、无效或并发变更的任务会继续留在 pending 队列。PR 审查最多包含 20 个文件和 12,000 个补丁字符。回答和用量会显示在 job summary。

UTC 定时为 23:00 和 13:00（日本时间次日 08:00 和 22:00）。只有 main 上与对应日本时间小时匹配的首次定时运行可以发送。超出小时的延迟运行会安全失败。每个非空批次先创建一个指向工作流提交的持久标签 `refs/tags/ai-ci-reservations/YYYY-MM-DD-HHMM`。每天两个可能的标签就是请求计数器，不得删除或移动。重复、权限错误、超时或结果不明确的预留都不能授权请求。Provider 失败会消耗该时段额度。没有重试、重定向、补跑或备用 Provider。

`ai-batch.yml` 是仓库自动化唯一调用模型 API 的工作流。Pro Bot 维护操作只验证 GitHub App 身份和仓库读取权限；CI 和桌面 QA 不会调用模型。预留键使用日本日历日期，因此 08:00 和 22:00 时段相互独立，延迟运行不会滚入后续时段或日期。调度器独立于 `ci.yml`；常规 CI 按原触发条件运行，不会等待 AI Batch。

配置模型为 `openai/gpt-6-luna`。唯一允许的 Provider 是 `openai`，且 `AI_CI_FALLBACK_ENABLED` 必须为 false。更改配额变量不能提高每日两个时段的限制。`OPENAI_API_KEY` 只能作为 Actions secret 使用。仓库不会估算货币成本。

离线检查：`node --test scripts/ai-ci/*.test.mjs .github/scripts/pro-bot-provider-client.test.mjs`。
