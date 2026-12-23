import { useEffect, useState } from 'react'
import type { GeminiModel } from '../lib/ai/gemini'

type State = { key: string; models: GeminiModel[]; error: string | null }

/** Fetches the Gemini models a key can use, while `enabled`. */
export function useGeminiModels(apiKey: string, enabled: boolean) {
  const [state, setState] = useState<State>({ key: '', models: [], error: null })

  useEffect(() => {
    if (!enabled || !apiKey || state.key === apiKey) return
    let cancelled = false
    // Wait for typing to settle before calling the API.
    const timer = setTimeout(async () => {
      try {
        const { listModels } = await import('../lib/ai/gemini')
        const models = await listModels(apiKey)
        if (!cancelled) setState({ key: apiKey, models, error: null })
      } catch {
        if (!cancelled) setState({ key: apiKey, models: [], error: 'Couldn’t load models. Check the key.' })
      }
    }, 500)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [apiKey, enabled, state.key])

  return state.key === apiKey ? state : { models: [], error: null }
}
