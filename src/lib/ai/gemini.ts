import { ApiError, FinishReason, GoogleGenAI } from '@google/genai'
import { SYSTEM_PROMPT, usableHistory, type StreamReply } from './prompt'

// Gemini models often return 503 "high demand" for a few seconds at a time.
// The SDK retries 408/429/5xx when retries are configured; keep the total wait
// short (about 1s + 2s) so a voice conversation doesn't stall for long.
const client = (apiKey: string) =>
  new GoogleGenAI({ apiKey, httpOptions: { retryOptions: { attempts: 3, initialDelay: 1, maxDelay: 4 } } })

/** Streams Gemini's reply. */
export const streamReply: StreamReply = async (history, apiKey, model, onText, signal) => {
  // The key lives in this browser only; requests go straight to the Gemini API.
  const ai = client(apiKey)

  const contents = usableHistory(history).map((m) => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: m.text }],
  }))

  const stream = await ai.models.generateContentStream({
    model,
    contents,
    config: { systemInstruction: SYSTEM_PROMPT, abortSignal: signal },
  })

  let text = ''
  let finishReason: FinishReason | undefined
  for await (const chunk of stream) {
    if (signal.aborted) break
    finishReason = chunk.candidates?.[0]?.finishReason ?? finishReason
    if (chunk.text) {
      text += chunk.text
      onText(text)
    }
  }

  if (!text && (finishReason === FinishReason.SAFETY || finishReason === FinishReason.PROHIBITED_CONTENT)) {
    throw new Error('Talk-GPT couldn’t answer that one. Try asking another way.')
  }
  return text
}

export type GeminiModel = { id: string; name: string }

/** Lists the Gemini chat models this key can use. */
export async function listModels(apiKey: string): Promise<GeminiModel[]> {
  const ai = client(apiKey)
  const models: GeminiModel[] = []
  for await (const m of await ai.models.list({ config: { pageSize: 100 } })) {
    const id = m.name?.replace(/^models\//, '') ?? ''
    // Keep text chat models; skip speech, image, embedding and live-audio variants.
    if (!id.startsWith('gemini') || !m.supportedActions?.includes('generateContent')) continue
    if (/tts|image|embedding|live|audio/i.test(id)) continue
    models.push({ id, name: m.displayName ?? id })
  }
  return models
}

export function describeError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 400 && /api key/i.test(error.message)) return 'Your Gemini API key was rejected. Check it in Voice settings.'
    if (error.status === 401 || error.status === 403) return 'Your Gemini API key was rejected. Check it in Voice settings.'
    if (error.status === 404) return 'That Gemini model isn’t available. Pick another one in Voice settings.'
    if (error.status === 429) return 'Gemini rate limit or quota reached. Wait a moment and try again.'
    if (error.status === 503 || error.status === 529) {
      return 'This Gemini model is overloaded right now. Try again in a moment, or pick another model in Voice settings.'
    }
    return `The Gemini API returned an error (${error.status}).`
  }
  if (error instanceof TypeError) return 'Couldn’t reach the Gemini API. Check your connection.'
  if (error instanceof Error) return error.message
  return 'Something went wrong.'
}
