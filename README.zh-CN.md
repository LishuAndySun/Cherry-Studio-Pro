# 🍒 Cherry Studio Pro

**Cherry Studio Pro — Cherry Studio 的增强版**

Cherry Studio Pro 是官方 [Cherry Studio](https://github.com/CherryHQ/cherry-studio) 项目的**增强版（Enhanced Edition）**。它在上游 Cherry Studio 代码库的基础上构建，致力于增强现有能力、优化用户体验和工作流，并引入实用的附加功能——同时尽可能保持与上游的兼容性。

Cherry Studio Pro **不是**独立开发的替代品。它是 CherryHQ/Cherry-Studio 的永久分支，会跟踪上游改进，并在其之上分发 Pro 特定增强功能。

---

**English** | [中文](./README.zh-CN.md) | [上游项目](https://github.com/CherryHQ/cherry-studio) | [文档](docs/dev/contrib/development.md)

## 项目简介

Cherry Studio 是一款面向 Windows、macOS 和 Linux 的 AI 工作站。它让你在一个地方与多个模型对话、使用智能体、构建知识库、生成图像并自动化日常任务。

Cherry Studio Pro 在上游 Cherry Studio 产品的基础上叠加 Pro 特定增强功能。上游 Cherry Studio 中的所有功能依然可用；Pro 在此基础上额外添加能力和工作流改进，同时仍是上游项目的分支。

## 项目愿景

- **增强而非替换。** 优化现有的 Cherry Studio 产品，而非从头重建。
- **保持上游兼容。** 让 Cherry Studio Pro 保持为 CherryHQ/Cherry-Studio 的可追踪分支，以便上游修复和功能持续合入。
- **增加真实价值。** 只交付能够显著改善能力、用户体验或工作流的 Pro 特定功能。
- **保持透明。** 清晰区分继承自上游的功能与 Pro 特定增强功能，绝不声称未实现的功能已可用。

## 为什么选择 Cherry Studio Pro？

Cherry Studio Pro 的存在是为了提供上游项目未提供的增强功能，同时不放弃上游代码库和社区：

- **增强能力** — 叠加在上游产品之上的附加功能和改进。
- **改进的 UX 和工作流** — 对用户与模型、智能体、知识库和工具交互方式的优化。
- **上游兼容性** — 更改尽可能与上游 Cherry Studio 保持兼容，避免你被锁定在独立产品中。
- **永久分支关系** — Cherry Studio Pro 是且将继续是 CherryHQ/Cherry-Studio 的分支，而非独立替代品。

## 功能

下文将**继承自上游的功能**（Cherry Studio 中可用）与 **Pro 特定增强功能**（Cherry Studio Pro 添加）加以区分。

### 继承自上游 Cherry Studio

这些功能来自上游 Cherry Studio 代码库，由 CherryHQ 团队维护：

- **智能体与自动化** — 创建带有指令、工作区、模型和工具权限的智能体；操作文件、运行命令，并使用浏览器和计算机自动化工具；通过 Skills 和 MCP（模型上下文协议）服务器扩展能力；运行定时任务并通过通道连接智能体。
- **模型与对话** — 连接 OpenAI、Anthropic、Gemini 和其他云服务商，或添加自定义兼容服务；通过 Ollama 和 LM Studio 使用本地模型；自定义助手并在单次对话中比较多个模型；阅读和共享带 Markdown、代码高亮、公式、Mermaid 图表和对话导出的丰富回复。
- **知识与文档** — 从文件、文件夹和网页构建本地知识库；处理 PDF、Office 文档、图像和文本，带有 OCR 和文档处理选项；用 Markdown 笔记组织想法，在文件库中管理附件和生成的文件。
- **创意与日常工具** — 使用支持的图像模型生成和编辑图像；翻译文本和文档；搜索网页，在对话和知识库中查找内容；通过 Mini Apps 打开基于 Web 的工具，或使用统一网关将其他应用连接到配置的模型。
- **语音与工作区** — 听写消息并聆听回复，提供语音识别和文本转语音选项，包括本地模型；使用选项卡和分离窗口、窗口固定、快速助手和文本选择工具；使用浅色和深色主题、布局和自定义 CSS 自定义工作区；将对话历史和知识库保存在本地，提供本地和 WebDAV 备份选项。

模型和工具的可用性取决于你的服务商、操作系统和配置。某些功能需要 API 凭据、下载的模型、附加依赖或系统权限。

### Pro 特定增强功能

Cherry Studio Pro 在上游 Cherry Studio 基础上添加以下增强功能：

- **增强能力** — 叠加在上游产品之上的附加功能（详情按发布版本记录）。
- **改进的用户体验和工作流** — 对核心交互模型的优化。

Pro 特定功能由 Cherry Studio Pro 项目发布和维护。其可用性和行为可能与上游 Cherry Studio 不同。

> **透明度说明：** 本 README 从高层面描述项目结构和关系，不枚举每个单独功能。如需完整、最新的功能列表，请参阅上游 Cherry Studio 文档和 Cherry Studio Pro 发行说明。

## 截图

本仓库中未包含截图，因为尚未提供 Pro 特定截图。未经验证准确代表 Cherry Studio Pro，请勿添加占位符或上游截图。

## 安装

Cherry Studio Pro 从上游 Cherry Studio 发布渠道分发，带有应用的 Pro 特定增强功能。本项目不发布单独的下载链接。

要从源代码构建和运行 Cherry Studio Pro：

1. 克隆本仓库：
   ```bash
   git clone https://github.com/<你的分支>/Cherry-Studio-Pro.git
   cd Cherry-Studio-Pro
   ```

2. 安装依赖（需要 Node.js 和 pnpm）：
   ```bash
   pnpm install
   ```

3. 设置环境：
   ```bash
   cp .env.example .env
   ```

4. 启动开发服务器：
   ```bash
   pnpm dev
   ```

完整的设置说明请参阅 [开发](#development) 部分和 [开发者指南](docs/dev/contrib/development.md)。

本 README 不提供打包的二进制文件和下载链接。分发信息请参阅上游 Cherry Studio 发布版本和 Cherry Studio Pro 项目发布版本。

## 快速入门

启动 Cherry Studio Pro 后：

1. 配置至少一个模型提供商（OpenAI、Anthropic、Gemini、Ollama、LM Studio 或自定义兼容服务）。
2. 创建对话或智能体并开始对话。
3. 可选：从本地文件、文件夹或网页构建知识库。
4. 按需探索 Mini Apps、图像生成、翻译和语音功能。

完整的用户文档由上游 Cherry Studio 项目在 [cherryai.com/docs/en/](https://cherryai.com/docs/en/) 维护。Pro 特定行为和差异记录在 Cherry Studio Pro 发行说明中。

## 路线图

Cherry Studio Pro 遵循上游 Cherry Studio 路线图处理继承功能，并为 Pro 特定增强功能维护自己的路线图。上游工作在 [CherryHQ 项目看板](https://github.com/orgs/CherryHQ/projects/7) 和 [GitHub Issues](https://github.com/CherryHQ/cherry-studio/issues) 中跟踪。Pro 特定计划在本仓库中维护。

本 README 不发布发布日期或版本。当前计划请查看项目发布版本和议题。

## 开发

Cherry Studio Pro 使用 pnpm、Node.js 和 Electron。完整的开发设置请参阅 [开发者指南](docs/dev/contrib/development.md)。

### 快速开始

```bash
# 1. 安装依赖
pnpm install

# 2. 复制环境示例
cp .env.example .env

# 3. 启动开发
pnpm dev
```

### 关键开发资源

- [开发者指南](docs/dev/contrib/development.md) — 环境设置、IDE 配置、Windows 符号链接支持和项目安装步骤。
- [分支策略](docs/dev/contrib/branching-strategy.md) — 分支模型、PR 指南和版本标签管理。
- [架构概览](docs/dev/references/architecture/README.md) — 跨进程架构、数据流和单体仓库映射。
- [数据系统](docs/dev/references/data/README.md) — DataApi、Preference、Cache 和 BootConfig 用法。
- [IpcApi 参考](docs/dev/references/ipc/README.md) — 将命令式调用路由到主进程。

### 测试

运行测试套件：

```bash
pnpm test
```

运行 lint 和格式化：

```bash
pnpm lint
pnpm exec oxfmt --write .
```

## 上游关系

Cherry Studio Pro 是 [CherryHQ/Cherry-Studio](https://github.com/CherryHQ/cherry-studio) 的**永久分支**。

- **不是替代品。** Cherry Studio Pro 不替代上游 Cherry Studio。它是基于上游代码库的增强版。
- **跟踪上游。** Cherry Studio Pro 跟踪上游改进，并在其之上分发 Pro 特定增强功能。
- **兼容性。** 更改尽可能与上游 Cherry Studio 保持兼容。
- **归属。** 上游 Cherry Studio 的代码、版权和许可继续归属于 CherryHQ 团队和原始 Cherry Studio 项目。请参阅 [许可](#license) 部分。

因为 Cherry Studio Pro 是一个分支，它继承上游项目的许可条款、版权通知和归属要求。Cherry Studio Pro 的贡献者根据本仓库相同的条款为其 Pro 特定贡献授权。

## 贡献

代码、错误报告、文档、翻译、产品想法和社区支持方面的贡献均受欢迎。

### 如何贡献

1. 阅读 [贡献指南](docs/dev/contrib/development.md) 和 [分支策略](docs/dev/contrib/branching-strategy.md)。
2. Fork 本仓库，从 `main` 创建一个专注的分支。
3. 验证你的更改，用 `git commit -S --signoff` 签名并添加签署信，然后向 `main` 发起拉取请求。
4. 在 PR 描述中明确区分继承自上游的更改与 Pro 特定增强功能。

使用 `git commit -S --signoff` 提交。使用 `git cat-file commit HEAD` 验证 `gpgsig` 头，并检查推送的 PR 提交在 GitHub 上显示 `Verified`。

### 提交前

- 使用 `pnpm lint` 进行只读检查，或使用 `pnpm lint:fix` 应用 Oxlint 修复。
- 使用 `pnpm exec oxfmt --write <files>` 格式化更改的文件。
- 对于仅文档的更改，使用 `pnpm docs:check` 和更改的文件格式化作为本地验证门禁。

## 许可

Cherry Studio Pro 基于上游 Cherry Studio 代码库构建，后者受标准 GNU Affero 通用公共许可证 v3.0（AGPL-3.0）约束，许可文本可在 https://www.gnu.org/licenses/agpl-3.0.html 获取。

Cherry Studio Pro 的商业用途是被允许的，前提是完全遵守 AGPL-3.0 许可证的条款和条件。

上游 Cherry Studio 的版权、许可条款和归属得以保留。Cherry Studio Pro 特定增强功能按相同的 AGPL-3.0 条款授权。

---

本 README 描述的是 Cherry Studio Pro，即 Cherry Studio 的增强版。它不发明下载链接、截图、发布版本或功能。所有内部文档链接均为相对链接，并在本仓库内解析。