import Anthropic from '@anthropic-ai/sdk'
import { SYSTEM_PROMPT, usableHistory, type StreamReply } from './prompt'

/** Streams Claude's reply. */
export const streamReply: StreamReply = async (history, apiKey, model, onText, signal) => {
  // The key lives in this browser only; requests go straight to the Anthropic API.
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true })

  const messages: Anthropic.Beta.BetaMessageParam[] = usableHistory(history).map((m) => ({
    role: m.role,
    content: m.text,
  }))

  const stream = client.beta.messages.stream(
    {
      model,
      max_tokens: 64000,
      system: SYSTEM_PROMPT,
      output_config: { effort: 'low' },
      // If the model declines, the API retries on a fallback model in the same call.
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      messages,
    },
    { signal },
  )

  let text = ''
  stream.on('text', (delta) => {
    text += delta
    onText(text)
  })

  const final = await stream.finalMessage()
  if (final.stop_reason === 'refusal' && !text) {
    throw new Error('Talk-GPT couldn’t answer that one. Try asking another way.')
  }
  return text
}

export function describeError(error: unknown): string {
  if (error instanceof Anthropic.AuthenticationError) return 'Your Anthropic API key was rejected. Check it in Voice settings.'
  if (error instanceof Anthropic.RateLimitError) return 'Too many requests right now. Wait a moment and try again.'
  if (error instanceof Anthropic.APIConnectionError) return 'Couldn’t reach the Anthropic API. Check your connection.'
  if (error instanceof Anthropic.APIError) return `The Anthropic API returned an error (${error.status ?? 'unknown'}).`
  if (error instanceof Error) return error.message
  return 'Something went wrong.'
}
