/**
 * Sampling settings + Model/Provider capabilities → final `temperature` / `topP`
 * / `maxOutputTokens`. The settings come from an assistant, or from a feature
 * that keeps its own (translate).
 */

import type { ProviderOptions } from '@ai-sdk/provider-utils'

import { loggerService } from '@logger'
import type { SamplingSettings } from '@main/ai/types'
import type { EndpointType, Model } from '@shared/data/types/model'
import type { AiSdkParam } from '@shared/types/aiSdk'
import {
  isGemini3Model,
  isGemini4Model,
  isMaxTemperatureOneModel,
  isQwenModel,
  isSupportTemperatureModel,
  isSupportTopPModel
} from '@shared/utils/model'

import type { ResolvedReasoningInvocation } from './reasoningSerializers'

const logger = loggerService.withContext('modelParameters')

/** The two sampling fields these gates read; `maxTokens` has no gate of its own. */
export type GatedSampling = Pick<SamplingSettings, 'temperature' | 'enableTemperature' | 'topP' | 'enableTopP'>

/** Registry support plus the existing family policies for omitting explicit sampling. */
function modelAcceptsSamplingParam(model: Model, key: 'temperature' | 'topP'): boolean {
  if (isGemini3Model(model)) return false
  return key === 'temperature' ? isSupportTemperatureModel(model) : isSupportTopPModel(model)
}

type SamplingParams = {
  standardParams: Record<string, unknown>
  providerOptions: ProviderOptions
  bodyParams: Record<string, unknown>
}

/** Sanitize model parameters after all request overrides have been merged. */
export function stripUnsupportedModelParams(params: SamplingParams, model: Model): SamplingParams {
  const acceptsTemperature = modelAcceptsSamplingParam(model, 'temperature')
  const acceptsTopP = modelAcceptsSamplingParam(model, 'topP')
  const gemini4 = isGemini4Model(model)
  const normalizeTemperature = model.providerId === 'dashscope' && isQwenModel(model)
  const support = model.parameterSupport
  const temperatureRange = support?.temperature?.range ?? support?.temperature
  const topPRange = support?.topP?.range ?? support?.topP
  const acceptsFrequencyPenalty = !gemini4 && !isGemini3Model(model) && support?.frequencyPenalty !== false
  const acceptsPresencePenalty = !gemini4 && !isGemini3Model(model) && support?.presencePenalty !== false
  const hasSamplingRange =
    temperatureRange?.min !== undefined ||
    temperatureRange?.max !== undefined ||
    topPRange?.min !== undefined ||
    topPRange?.max !== undefined
  if (
    acceptsTemperature &&
    acceptsTopP &&
    acceptsFrequencyPenalty &&
    acceptsPresencePenalty &&
    !hasSamplingRange &&
    !normalizeTemperature
  )
    return params

  function strip<T>(values: Record<string, T>): Record<string, T | number> {
    const cleaned: Record<string, T | number> = { ...values }
    if (!acceptsTemperature) delete cleaned.temperature
    if (!acceptsTopP) {
      delete cleaned.topP
      delete cleaned.top_p
    }
    if (!acceptsFrequencyPenalty) {
      delete cleaned.frequencyPenalty
      delete cleaned.frequency_penalty
    }
    if (!acceptsPresencePenalty) {
      delete cleaned.presencePenalty
      delete cleaned.presence_penalty
    }
    for (const key of ['temperature', 'topP', 'top_p'] as const) {
      const range = key === 'temperature' ? temperatureRange : topPRange
      const value = cleaned[key]
      if (typeof value !== 'number' || !Number.isFinite(value)) continue
      cleaned[key] = Math.min(range?.max ?? Infinity, Math.max(range?.min ?? -Infinity, value))
    }
    if (gemini4) {
      delete cleaned.topK
      delete cleaned.top_k
    }
    if (gemini4) {
      delete cleaned.cachedContent
      delete cleaned.cached_content
    }
    if (
      normalizeTemperature &&
      typeof cleaned.temperature === 'number' &&
      Number.isFinite(cleaned.temperature) &&
      cleaned.temperature >= 2
    ) {
      cleaned.temperature = 1.9
    }
    return cleaned
  }

  return {
    standardParams: strip(params.standardParams),
    providerOptions: Object.fromEntries(
      Object.entries(params.providerOptions).map(([namespace, options]) => [namespace, strip(options)])
    ),
    bodyParams: strip(params.bodyParams)
  }
}

/** `undefined` falls back to the provider default. */
export function getTemperature(
  settings: GatedSampling,
  model: Model,
  _reasoning: Pick<ResolvedReasoningInvocation, 'kind'>
): number | undefined {
  void _reasoning
  if (isGemini3Model(model)) {
    logger.info(`Gemini 3.x model ${model.id} uses default sampling settings, disabling temperature`)
    return undefined
  }

  if (!settings.enableTemperature) return undefined

  if (!isSupportTemperatureModel(model)) {
    logger.info(`Model ${model.id} does not support temperature, disabling temperature`)
    return undefined
  }

  let temperature = settings.temperature

  if (isMaxTemperatureOneModel(model) && temperature > 1) {
    logger.info(`Model ${model.id} has max temperature of 1, clamping temperature from ${temperature} to 1`)
    temperature = 1
  }

  return temperature
}

/** Temperature wins when both are enabled on mutually-exclusive models. */
export function getTopP(
  settings: GatedSampling,
  model: Model,
  _reasoning: Pick<ResolvedReasoningInvocation, 'kind'>
): number | undefined {
  void _reasoning
  if (isGemini3Model(model)) {
    logger.info(`Gemini 3.x model ${model.id} uses default sampling settings, disabling topP`)
    return undefined
  }

  if (!settings.enableTopP) return undefined

  if (!isSupportTopPModel(model)) {
    logger.info(`Model ${model.id} does not support topP, disabling topP.`)
    return undefined
  }

  return settings.topP
}

export function filterStandardParams(
  standardParams: Partial<Record<AiSdkParam, any>>,
  model: Model
): Partial<Record<AiSdkParam, any>> {
  if ((isGemini3Model(model) || isGemini4Model(model)) && 'topK' in standardParams) {
    const { topK, ...rest } = standardParams
    logger.info(`Gemini model ${model.id} uses default sampling settings, dropping topK=${topK} from custom params`)
    return rest
  }

  return standardParams
}

export function adjustMaxOutputTokensForReasoning(
  maxOutputTokens: number | undefined,
  _endpointType: EndpointType | undefined,
  _reasoning: Pick<ResolvedReasoningInvocation, 'budgetTokens'>
): number | undefined {
  void _endpointType
  void _reasoning
  return maxOutputTokens
}
