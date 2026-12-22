# @cherrystudio/ai-sdk-provider

CherryIN provider bundle for the [Vercel AI SDK](https://ai-sdk.dev/).  
It exposes the CherryIN OpenAI-compatible entrypoints and dynamically routes Gemini model ids to their CherryIN upstream equivalents.

## Installation

```bash
npm install ai @cherrystudio/ai-sdk-provider @ai-sdk/google @ai-sdk/openai
# or
pnpm add ai @cherrystudio/ai-sdk-provider @ai-sdk/google @ai-sdk/openai
```

> **Note**: This package requires peer dependencies `ai`, `@ai-sdk/google`, and `@ai-sdk/openai` to be installed.

## Usage

```ts
import { createCherryIn, cherryIn } from '@cherrystudio/ai-sdk-provider'

const cherryInProvider = createCherryIn({
  apiKey: process.env.CHERRYIN_API_KEY,
  // optional overrides:
  // baseURL: 'https://open.cherryin.net/v1',
  // geminiBaseURL: 'https://open.cherryin.net/gemini/v1beta',
})

// Chat models will auto-route based on the model id prefix:
const openaiModel = cherryInProvider.chat('gpt-4o-mini')
const geminiModel = cherryInProvider.chat('gemini-2.0-pro-exp')

const { text } = await openaiModel.invoke('Hello CherryIN!')
```

The provider also exposes `completion`, `responses`, `embedding`, `image`, `transcription`, and `speech` helpers aligned with the upstream APIs.

See [AI SDK docs](https://ai-sdk.dev/providers/community-providers/custom-providers) for configuring custom providers.
