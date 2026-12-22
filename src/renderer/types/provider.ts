import * as z from 'zod'

export const ProviderTypeSchema = z.enum([
  'openai',
  'openai-response',
  'gemini',
  'azure-openai',
  'vertexai',
  'mistral',
  'aws-bedrock',
  'new-api',
  'gateway',
  'ollama'
])

export type ProviderType = z.infer<typeof ProviderTypeSchema>
