/**
 * Message Converter Factory
 *
 * Factory for creating message converters based on input format.
 * Uses generics for type-safe converter creation.
 */

import type { ReasoningCacheReaders } from '../../reasoningCache'
import { type GeminiGenerateContentRequest, GeminiMessageConverter } from '../converters/GeminiMessageConverter'
import { type ExtendedChatCompletionCreateParams, OpenAiMessageConverter } from '../converters/OpenAiMessageConverter'
import {
  OpenAiResponsesMessageConverter,
  type ResponsesCreateParams
} from '../converters/OpenAiResponsesMessageConverter'
import type { IMessageConverter, InputFormat } from '../interfaces'

/**
 * Type mapping from input format to parameter type
 */
export type InputParamsMap = {
  openai: ExtendedChatCompletionCreateParams
  'openai-responses': ResponsesCreateParams
  gemini: GeminiGenerateContentRequest
}

/**
 * Message Converter Factory
 *
 * Creates message converters for different input formats with type safety.
 *
 * @example
 * ```typescript
 * const converter = MessageConverterFactory.create('openai', {
 *   googleReasoningCache,
 *   openRouterReasoningCache
 * })
 * // converter is typed as IMessageConverter<MessageCreateParams>
 * const messages = converter.toAiSdkMessages(params)
 * const options = converter.extractStreamOptions(params)
 * ```
 */
export class MessageConverterFactory {
  /**
   * Create a message converter for the specified input format
   *
   * @param format - A supported input format.
   * @param options - Optional converter options
   * @returns A typed message converter instance
   */
  static create<T extends InputFormat>(
    format: T,
    _options: ReasoningCacheReaders = {}
  ): IMessageConverter<InputParamsMap[T]> {
    void _options
    if (format === 'openai') {
      return new OpenAiMessageConverter() as IMessageConverter<InputParamsMap[T]>
    }
    if (format === 'openai-responses') {
      return new OpenAiResponsesMessageConverter() as IMessageConverter<InputParamsMap[T]>
    }
    if (format === 'gemini') {
      return new GeminiMessageConverter() as IMessageConverter<InputParamsMap[T]>
    }
    throw new Error('Unsupported input format')
  }
}

export default MessageConverterFactory
