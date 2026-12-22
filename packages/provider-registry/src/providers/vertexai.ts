import { defineProvider } from './types'
const geminiWebToolModels = [
  'gemini-2',
  'gemini-3',
  'gemini-4-argon',
  'gemini-flash-latest',
  'gemini-pro-latest',
  'gemini-flash-lite-latest',
  'gemini-4-hydrogen',
  'gemini-4-neon',
  'gemini-4-carbon'
]

export default defineProvider({
  id: 'vertexai',
  name: 'VertexAI',
  supplementModelsFromRegistry: true,
  availableInEditions: ['global'],
  defaultChatEndpoint: 'google-generate-content',
  endpointConfigs: {
    'google-generate-content': {
      adapterFamily: 'google-vertex'
    }
  },
  serverTools: [
    {
      id: 'web-search',
      modelScope: 'model-dependent',
      modelIdPrefixes: [...geminiWebToolModels],
      imageModelIds: ['gemini-3-pro-image', 'gemini-3-pro-image-preview']
    },
    {
      id: 'url-context',
      modelScope: 'model-dependent',
      modelIdPrefixes: geminiWebToolModels,
      vendors: ['gemini']
    }
  ],
  metadata: {
    website: {
      apiKey: 'https://console.cloud.google.com/apis/credentials',
      docs: 'https://cloud.google.com/vertex-ai/generative-ai/docs',
      models: 'https://cloud.google.com/vertex-ai/generative-ai/docs/learn/models',
      official: 'https://cloud.google.com/vertex-ai'
    }
  },
  modelsDevProvider: 'google-vertex'
})
