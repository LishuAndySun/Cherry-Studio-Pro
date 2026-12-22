import type { ReactNode } from 'react'

import { CodeCli } from '@shared/types/codeCli'
import type { ModelConfiguredCli } from '@shared/utils/cliConfig'

import { CodexConfigFields } from './tools/CodexConfigFields'
import { DeepSeekHarnessConfigFields } from './tools/DeepSeekHarnessConfigFields'
import { KimiConfigFields } from './tools/KimiConfigFields'
import { OpenCodeConfigFields } from './tools/OpenCodeConfigFields'
import { QwenConfigFields } from './tools/QwenConfigFields'

interface ToolFieldRenderOptions {
  cliTool: CodeCli | ModelConfiguredCli
  config: Record<string, unknown>
  onChange: (next: Record<string, unknown>) => void
  section: 'basic' | 'advanced'
}

export function renderToolFields({ cliTool, config, onChange, section }: ToolFieldRenderOptions): ReactNode {
  switch (cliTool) {
    case CodeCli.OPENAI_CODEX:
      return <CodexConfigFields config={config} onChange={onChange} section={section} />
    case CodeCli.OPEN_CODE:
    case 'kilo':
      return <OpenCodeConfigFields config={config} onChange={onChange} section={section} />
    case CodeCli.QWEN_CODE:
      return <QwenConfigFields config={config} onChange={onChange} section={section} />
    case CodeCli.KIMI_CODE:
      return <KimiConfigFields config={config} onChange={onChange} section={section} />
    case CodeCli.DEEPSEEK_HARNESS:
      if (section === 'advanced') return null
      return <DeepSeekHarnessConfigFields config={config} onChange={onChange} section={section} />
    default:
      return null
  }
}
