export type ChatMessage = {
  id: string
  role: 'user' | 'assistant'
  text: string
  /** How a user message was entered. */
  source?: 'voice' | 'text'
  /** Which model wrote an assistant reply, e.g. "Claude Opus 5.5". */
  model?: string
  /** True while the assistant reply is still streaming in. */
  pending?: boolean
  error?: string
}

export type Conversation = {
  id: string
  title: string
  messages: ChatMessage[]
  updatedAt: number
}

export type ModelId = 'claude-opus-5-5' | 'claude-sonnet-5-5' | 'claude-haiku-5-5'

export type Provider = 'anthropic' | 'gemini'

export type TtsEngine = 'browser' | 'kokoro'

export type Settings = {
  /** Which AI answers. */
  provider: Provider
  /** Anthropic API key. */
  apiKey: string
  /** Claude model. */
  model: ModelId
  geminiApiKey: string
  /** Gemini model id, e.g. gemini-3.8-flash. */
  geminiModel: string
  /** Which text-to-speech engine reads replies. */
  ttsEngine: TtsEngine
  /** SpeechSynthesisVoice.voiceURI for the browser engine; empty means the browser default. */
  voiceURI: string
  /** Base URL of the local Kokoro server. */
  kokoroUrl: string
  /** Kokoro voice id, e.g. af_heart. */
  kokoroVoice: string
  rate: number
  readAloud: boolean
  /** Start listening again after a reply finishes reading. */
  autoListen: boolean
}
