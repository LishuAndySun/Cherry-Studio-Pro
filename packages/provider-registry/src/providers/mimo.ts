import type { ReasoningSupport } from '../schemas/model'
import type { ReasoningWireProfile } from '../schemas/reasoningWire'
import { defineProvider } from './types'
import { EFFORT, modeWire } from './wires'

const toggleSupport: ReasoningSupport = {
  controls: [{ kind: 'toggle', default: true }]
}

const chatWire: ReasoningWireProfile = modeWire('thinking.type', { off: 'disabled', auto: 'enabled' })

const responsesWire: ReasoningWireProfile = modeWire(
  'reasoningEffort',
  { off: 'none', auto: EFFORT },
  { autoEffort: 'medium' }
)

export default defineProvider({
  id: 'mimo',
  name: 'Xiaomi MiMo',
  availableInEditions: ['global', 'cn'],
  defaultChatEndpoint: 'openai-chat-completions',
  endpointConfigs: {
    'openai-chat-completions': {
      adapterFamily: 'openai-compatible',
      baseUrl: 'https://api.xiaomimimo.com',
      reasoningFormat: { type: 'openai-chat' }
    },
    'openai-responses': {
      adapterFamily: 'openai',
      baseUrl: 'https://api.xiaomimimo.com',
      reasoningFormat: { type: 'openai-responses' }
    }
  },
  metadata: {
    website: {
      apiKey: 'https://platform.xiaomimimo.com/',
      docs: 'https://mimo.mi.com/docs/zh-CN',
      models: 'https://mimo.mi.com/docs/zh-CN/quick-start/summary/model',
      official: 'https://mimo.mi.com/'
    }
  },
  overrides: [
    ...['mimo-v2.5', 'mimo-v2.5-pro', 'mimo-v2.6-flash', 'mimo-v2.6-pro', 'mimo-v2.6-pro-ultraspeed'].map(
      (apiModelId) => ({
        apiModelId,
        reasoningContracts: {
          'openai-chat-completions': { support: toggleSupport, wire: chatWire },
          'openai-responses': { support: toggleSupport, wire: responsesWire }
        }
      })
    ),
    {
      apiModelId: 'mimo-v2.5-pro-ultraspeed',
      reasoningContracts: {
        'openai-chat-completions': { support: { controls: [] }, wire: { disabled: true } },
        'openai-responses': { support: { controls: [] }, wire: { disabled: true } }
      }
    }
  ]
})
