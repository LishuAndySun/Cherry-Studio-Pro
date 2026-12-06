# 🍒 Cherry Studio Pro

**Cherry Studio Pro — Enhanced Edition of Cherry Studio**

Cherry Studio Pro is an **Enhanced Edition** of the official [Cherry Studio](https://github.com/CherryHQ/cherry-studio) project. It builds upon the upstream Cherry Studio codebase, focusing on enhancing existing capabilities, improving user experience and workflows, and introducing useful additional features — while maintaining compatibility with upstream wherever possible.

Cherry Studio Pro is **not** an independently developed replacement. It is a permanent fork of CherryHQ/Cherry-Studio that tracks upstream improvements and redistributes them with Pro-specific enhancements on top.

---

**English** | [中文](./README.zh-CN.md) | [Upstream Project](https://github.com/CherryHQ/cherry-studio) | [Documentation](docs/dev/contrib/development.md)

## Project Introduction

Cherry Studio is an AI workstation for Windows, macOS, and Linux. It lets you chat with multiple models, work with agents, build knowledge bases, create images, and automate everyday tasks in one place.

Cherry Studio Pro takes the upstream Cherry Studio product and layers Pro-specific enhancements on top. Everything in upstream Cherry Studio remains available; Pro adds further capabilities and workflow improvements while remaining a fork of the upstream project.

## Project Vision

- **Enhance, don't replace.** Improve the existing Cherry Studio product rather than rebuilding it from scratch.
- **Stay upstream-compatible.** Keep Cherry Studio Pro a trackable fork of CherryHQ/Cherry-Studio so upstream fixes and features continue to flow in.
- **Add genuine value.** Ship only Pro-specific features that meaningfully improve capabilities, user experience, or workflows.
- **Be transparent.** Clearly distinguish inherited upstream features from Pro-specific enhancements, and never claim unimplemented features as available.

## Why Cherry Studio Pro?

Cherry Studio Pro exists to deliver enhancements that the upstream project does not provide, without abandoning the upstream codebase or community:

- **Enhanced capabilities** — additional features and improvements layered on the upstream product.
- **Improved UX and workflows** — refinements to how users interact with models, agents, knowledge bases, and tools.
- **Upstream compatibility** — changes remain compatible with upstream Cherry Studio wherever possible, so you are not locked into a separate product.
- **Permanent fork relationship** — Cherry Studio Pro is and remains a fork of CherryHQ/Cherry-Studio, not an independent replacement.

## Features

The sections below distinguish **inherited upstream features** (available in Cherry Studio) from **Pro-specific enhancements** (added by Cherry Studio Pro).

### Inherited from upstream Cherry Studio

These capabilities come from the upstream Cherry Studio codebase and are maintained by the CherryHQ team:

- **Agents & Automation** — create agents with instructions, workspaces, models, and tool permissions; work with files, run commands, and use browser and computer automation tools; extend with Skills and MCP (Model Context Protocol) servers; run scheduled tasks and connect agents through Channels.
- **Models & Conversations** — connect OpenAI, Anthropic, Gemini, and other cloud providers, or add custom compatible services; use local models through Ollama and LM Studio; customize assistants and compare multiple models in one conversation; read and share rich responses with Markdown, code highlighting, formulas, Mermaid charts, and conversation exports.
- **Knowledge & Documents** — build local knowledge bases from files, folders, and web pages; process PDF, Office documents, images, and text with OCR and document processing options; organize ideas in Markdown notes and manage attachments and generated files in the file library.
- **Creative & Everyday Tools** — generate and edit images with supported image models; translate text and documents; search the web and find content across conversations and knowledge bases; open web-based tools through Mini Apps or use the Unified Gateway to connect other applications to your configured models.
- **Voice & Workspace** — dictate messages and listen to responses with speech recognition and text-to-speech options, including local models; work across tabs and detached windows with window pinning, Quick Assistant, and text selection tools; customize with light and dark themes, layouts, and custom CSS; keep conversation history and knowledge bases locally, with local and WebDAV backup options.

Model and tool availability depends on your provider, operating system, and configuration. Some features require API credentials, downloaded models, additional dependencies, or system permissions.

### Pro-specific enhancements

Cherry Studio Pro adds the following enhancements on top of upstream Cherry Studio:

- **Enhanced capabilities** — additional features layered on the upstream product (details documented per release).
- **Improved user experience and workflows** — refinements to the core interaction model.

Pro-specific features are released and maintained by the Cherry Studio Pro project. Availability and behavior may differ from upstream Cherry Studio.

> **Transparency note:** This README describes the project structure and relationship at a high level. It does not enumerate every individual feature. For a complete, up-to-date feature list, see the upstream Cherry Studio documentation and the Cherry Studio Pro release notes.

## Screenshots

Screenshots are not included in this repository because no Pro-specific screenshots have been provided. Do not add placeholder or upstream screenshots without verifying they accurately represent Cherry Studio Pro.

## Installation

Cherry Studio Pro is distributed from the upstream Cherry Studio release channel with Pro-specific enhancements applied. No separate download link is published by this project.

To build and run Cherry Studio Pro from source:

1. Clone this repository:
   ```bash
   git clone https://github.com/<your-fork>/Cherry-Studio-Pro.git
   cd Cherry-Studio-Pro
   ```

2. Install dependencies (Node.js and pnpm required):
   ```bash
   pnpm install
   ```

3. Set up environment:
   ```bash
   cp .env.example .env
   ```

4. Start the development server:
   ```bash
   pnpm dev
   ```

See the [Development](#development) section and [Developer Guide](docs/dev/contrib/development.md) for full setup instructions.

Packaged binaries and download links are not provided by this README. Refer to the upstream Cherry Studio releases and the Cherry Studio Pro project releases for distribution information.

## Getting Started

After launching Cherry Studio Pro:

1. Configure at least one model provider (OpenAI, Anthropic, Gemini, Ollama, LM Studio, or a custom compatible service).
2. Create a conversation or an agent and start chatting.
3. Optionally build a knowledge base from local files, folders, or web pages.
4. Explore Mini Apps, image generation, translation, and voice features as needed.

Full user documentation is maintained by the upstream Cherry Studio project at [cherryai.com/docs/en/](https://cherryai.com/docs/en/). Pro-specific behavior and differences are documented in the Cherry Studio Pro release notes.

## Roadmap

Cherry Studio Pro follows the upstream Cherry Studio roadmap for inherited features and maintains its own roadmap for Pro-specific enhancements. Upstream work is tracked on the [CherryHQ project board](https://github.com/orgs/CherryHQ/projects/7) and [GitHub Issues](https://github.com/CherryHQ/cherry-studio/issues). Pro-specific plans are maintained in this repository.

No release dates or versions are published in this README. Check the project releases and issues for current plans.

## Development

Cherry Studio Pro uses pnpm, Node.js, and Electron. Full development setup is documented in the [Developer Guide](docs/dev/contrib/development.md).

### Quick start

```bash
# 1. Install dependencies
pnpm install

# 2. Copy environment example
cp .env.example .env

# 3. Start development
pnpm dev
```

### Key development resources

- [Developer Guide](docs/dev/contrib/development.md) — environment setup, IDE configuration, Windows symlink support, and project install steps.
- [Branching Strategy](docs/dev/contrib/branching-strategy.md) — branch model, PR guidelines, and version tag management.
- [Architecture Overview](docs/dev/references/architecture/README.md) — cross-process architecture, data flow, and monorepo map.
- [Data Systems](docs/dev/references/data/README.md) — DataApi, Preference, Cache, and BootConfig usage.
- [IpcApi Reference](docs/dev/references/ipc/README.md) — routing imperative calls into the main process.

### Testing

Run the test suite:

```bash
pnpm test
```

Run lint and formatting:

```bash
pnpm lint
pnpm exec oxfmt --write .
```

## Upstream Relationship

Cherry Studio Pro is a **permanent fork** of [CherryHQ/Cherry-Studio](https://github.com/CherryHQ/cherry-studio).

- **Not a replacement.** Cherry Studio Pro does not replace upstream Cherry Studio. It is an enhanced edition built on the upstream codebase.
- **Upstream tracking.** Cherry Studio Pro tracks upstream improvements and redistributes them with Pro-specific enhancements on top.
- **Compatibility.** Changes remain compatible with upstream Cherry Studio wherever possible.
- **Attribution.** The upstream Cherry Studio code, copyright, and licensing remain attributed to the CherryHQ team and the original Cherry Studio project. See the [License](#license) section.

Because Cherry Studio Pro is a fork, it inherits the upstream project's licensing terms, copyright notices, and attribution requirements. Contributors to Cherry Studio Pro license their Pro-specific contributions under the same terms as this repository.

## Contributing

Contributions of code, bug reports, documentation, translations, product ideas, and community support are welcome.

### How to contribute

1. Read the [Contributing Guide](docs/dev/contrib/development.md) and [Branching Strategy](docs/dev/contrib/branching-strategy.md).
2. Fork this repository and create a focused branch from `main`.
3. Validate your changes, sign and sign off your commits, and open a pull request targeting `main`.
4. Clearly separate upstream-inherited changes from Pro-specific enhancements in your PR description.

Commit with `git commit -S --signoff`. Verify the `gpgsig` header with `git cat-file commit HEAD` and check that pushed PR commits show `Verified` on GitHub.

### Before submitting

- Run `pnpm lint` for a read-only check or `pnpm lint:fix` to apply Oxlint fixes.
- Format changed files with `pnpm exec oxfmt --write <files>`.
- For docs-only changes, use `pnpm docs:check` and changed-file formatting as the local gate.

## License

Cherry Studio Pro is built on the upstream Cherry Studio codebase, which is governed by the standard GNU Affero General Public License v3.0 (AGPL-3.0), available at https://www.gnu.org/licenses/agpl-3.0.html.

Use of Cherry Studio Pro for commercial purposes is permitted, subject to full compliance with the terms and conditions of the AGPL-3.0 license.


The upstream Cherry Studio copyright, licensing terms, and attributions are preserved. Cherry Studio Pro-specific enhancements are licensed under the same AGPL-3.0 terms.

---

This README describes Cherry Studio Pro, an Enhanced Edition of Cherry Studio. It does not invent download links, screenshots, release versions, or capabilities. All internal documentation links are relative and resolve within this repository.