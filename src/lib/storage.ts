import { useEffect, useState } from 'react'
import type { Conversation, Settings } from '../types'

const SETTINGS_KEY = 'talk-gpt.settings'
const CONVERSATIONS_KEY = 'talk-gpt.conversations'

export const defaultSettings: Settings = {
  provider: 'anthropic',
  apiKey: import.meta.env.VITE_ANTHROPIC_API_KEY ?? '',
  model: 'claude-opus-5-5',
  geminiApiKey: import.meta.env.VITE_GEMINI_API_KEY ?? '',
  geminiModel: 'gemini-3.8-flash',
  ttsEngine: 'browser',
  voiceURI: '',
  kokoroUrl: 'http://127.0.0.1:8880',
  kokoroVoice: 'af_heart',
  rate: 1,
  readAloud: true,
  autoListen: false,
}

function load<T>(key: string, fallback: T): T {
  try {
    // Also read data saved under the app's earlier name.
    const raw = localStorage.getItem(key) ?? localStorage.getItem(key.replace('talk-gpt.', 'murmur.'))
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

/** useState that persists to localStorage. `clean` tidies what was loaded. */
export function usePersistentState<T>(key: string, initial: () => T, clean: (value: T) => T = (v) => v) {
  const [value, setValue] = useState<T>(() => clean(load(key, initial())))
  useEffect(() => {
    localStorage.setItem(key, JSON.stringify(value))
  }, [key, value])
  return [value, setValue] as const
}

export function useSettings() {
  const [stored, setSettings] = usePersistentState<Settings>(SETTINGS_KEY, () => defaultSettings)
  const settings: Settings = {
    ...defaultSettings,
    ...stored,
    apiKey: stored.apiKey || defaultSettings.apiKey,
    geminiApiKey: stored.geminiApiKey || defaultSettings.geminiApiKey,
  }
  return [settings, setSettings] as const
}

export function useConversations() {
  return usePersistentState<Conversation[]>(
    CONVERSATIONS_KEY,
    () => [],
    // Earlier versions started with a demo chat; drop it.
    (all) => all.filter((c) => c.id !== 'demo-northern-lights'),
  )
}

export const newId = () => crypto.randomUUID()
