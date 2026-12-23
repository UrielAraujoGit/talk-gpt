import type { ChatMessage, ModelId, Provider, Settings } from '../../types'
import type { GeminiModel } from './gemini'

export const CLAUDE_MODELS: { id: ModelId; label: string }[] = [
  { id: 'claude-opus-5-5', label: 'Claude Opus 5.5' },
  { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5' },
  { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5 (fastest)' },
]

export const PROVIDER_NAMES: Record<Provider, string> = {
  anthropic: 'Anthropic',
  gemini: 'Gemini',
}

/** The API key and model for the selected provider. */
export function activeModel(settings: Settings) {
  return settings.provider === 'gemini'
    ? { apiKey: settings.geminiApiKey, model: settings.geminiModel }
    : { apiKey: settings.apiKey, model: settings.model }
}

/** Human-readable name of the selected model, e.g. "Claude Opus 5.5". */
export function modelLabel(settings: Settings, geminiModels: GeminiModel[] = []) {
  if (settings.provider === 'gemini') {
    return geminiModels.find((m) => m.id === settings.geminiModel)?.name ?? settings.geminiModel
  }
  return CLAUDE_MODELS.find((m) => m.id === settings.model)?.label.replace(/ \(.*\)$/, '') ?? settings.model
}

// Each SDK is loaded on first use to keep the initial bundle small.
const loadProvider = (provider: Provider) => (provider === 'gemini' ? import('./gemini') : import('./anthropic'))

/**
 * Streams the selected provider's reply. `onText` receives the full text so
 * far after every chunk. Errors are rethrown with a message fit to show the user.
 */
export async function streamReply(
  history: ChatMessage[],
  settings: Settings,
  onText: (text: string) => void,
  signal: AbortSignal,
): Promise<string> {
  const { apiKey, model } = activeModel(settings)
  if (!apiKey) {
    throw new Error(`Add your ${PROVIDER_NAMES[settings.provider]} API key in Voice settings to start chatting.`)
  }
  const provider = await loadProvider(settings.provider)
  try {
    return await provider.streamReply(history, apiKey, model, onText, signal)
  } catch (error) {
    if (signal.aborted) throw error
    throw new Error(provider.describeError(error), { cause: error })
  }
}
