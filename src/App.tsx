import { useCallback, useEffect, useRef, useState } from 'react'
import { ChatHeader } from './components/ChatHeader'
import { Composer } from './components/Composer'
import { AssistantMessage, UserMessage } from './components/Messages'
import { formatRate } from './lib/format'
import { SettingsDialog } from './components/SettingsDialog'
import { Sidebar } from './components/Sidebar'
import { useSpeechRecognition } from './hooks/useSpeechRecognition'
import { useKokoroServer, useKokoroSpeech } from './hooks/useKokoro'
import { useSpeechSynthesis, useVoices } from './hooks/useSpeechSynthesis'
import { ModelPicker } from './components/ModelPicker'
import { useGeminiModels } from './hooks/useGeminiModels'
import { activeModel, modelLabel, PROVIDER_NAMES, streamReply } from './lib/ai'
import { newId, useConversations, useSettings } from './lib/storage'
import type { ChatMessage, Conversation, Settings } from './types'

const titleFrom = (text: string) => (text.length > 40 ? `${text.slice(0, 40).trimEnd()}…` : text)

function App() {
  const [settings, setSettings] = useSettings()
  const [conversations, setConversations] = useConversations()
  const [activeId, setActiveId] = useState<string | null>(conversations[0]?.id ?? null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const abortRef = useRef<AbortController | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)

  const active = conversations.find((c) => c.id === activeId) ?? null
  const voices = useVoices()
  const voice = voices.find((v) => v.voiceURI === settings.voiceURI)
  const useKokoro = settings.ttsEngine === 'kokoro'
  const kokoro = useKokoroServer(settings.kokoroUrl, useKokoro)
  const voiceName = useKokoro
    ? (kokoro.voices.find((v) => v.id === settings.kokoroVoice)?.name ?? settings.kokoroVoice)
    : (voice?.name ?? 'Default')

  const updateSettings = (patch: Partial<Settings>) => setSettings((s) => ({ ...s, ...patch }))
  const geminiModels = useGeminiModels(settings.geminiApiKey, Boolean(settings.geminiApiKey))
  const geminiModelsRef = useRef(geminiModels.models)
  useEffect(() => {
    geminiModelsRef.current = geminiModels.models
  })

  const updateConversation = useCallback(
    (id: string, update: (c: Conversation) => Conversation) =>
      setConversations((all) => all.map((c) => (c.id === id ? update(c) : c))),
    [setConversations],
  )

  // Forward-declared so the TTS "finished" callback can start listening again.
  const startListeningRef = useRef<() => void>(() => {})
  const settingsRef = useRef(settings)
  useEffect(() => {
    settingsRef.current = settings
  })

  const onFinished = () => {
    if (settingsRef.current.autoListen) startListeningRef.current()
  }
  const browserTts = useSpeechSynthesis({ voice, rate: settings.rate, onFinished })
  const kokoroTts = useKokoroSpeech({
    url: settings.kokoroUrl,
    voice: settings.kokoroVoice,
    rate: settings.rate,
    onFinished,
  })
  const tts = useKokoro ? kokoroTts : browserTts

  // A failed speech request may mean the server stopped: look again.
  const { recheck: recheckKokoro } = kokoro
  useEffect(() => {
    if (kokoroTts.error) recheckKokoro()
  }, [kokoroTts.error, recheckKokoro])

  // Switching engines silences whichever one was talking.
  const { stop: stopBrowser } = browserTts
  const { stop: stopKokoro } = kokoroTts
  useEffect(() => {
    stopBrowser()
    stopKokoro()
  }, [settings.ttsEngine, stopBrowser, stopKokoro])

  const send = useCallback(
    async (text: string, source: 'voice' | 'text') => {
      tts.stop()
      abortRef.current?.abort()

      let conversationId = activeId
      const userMessage: ChatMessage = { id: newId(), role: 'user', text, source }
      const reply: ChatMessage = {
        id: newId(),
        role: 'assistant',
        text: '',
        pending: true,
        model: modelLabel(settingsRef.current, geminiModelsRef.current),
      }

      const existing = conversations.find((c) => c.id === conversationId)
      const history = [...(existing?.messages ?? []), userMessage]

      if (!existing) {
        conversationId = newId()
        const created: Conversation = {
          id: conversationId,
          title: titleFrom(text),
          messages: [userMessage, reply],
          updatedAt: Date.now(),
        }
        setConversations((all) => [created, ...all])
        setActiveId(conversationId)
      } else {
        updateConversation(existing.id, (c) => ({
          ...c,
          messages: [...c.messages, userMessage, reply],
          updatedAt: Date.now(),
        }))
        // Most recent chat first.
        setConversations((all) => [all.find((c) => c.id === existing.id)!, ...all.filter((c) => c.id !== existing.id)])
      }

      const id = conversationId!
      const patchReply = (patch: Partial<ChatMessage>) =>
        updateConversation(id, (c) => ({
          ...c,
          messages: c.messages.map((m) => (m.id === reply.id ? { ...m, ...patch } : m)),
        }))

      const controller = new AbortController()
      abortRef.current = controller
      setBusy(true)
      // Read the reply aloud while it streams in, starting with its first sentence.
      let reading = false
      let latest = ''
      const onText = (t: string) => {
        latest = t
        patchReply({ text: t })
        if (reading) tts.feed(reply.id, t, false)
        else if (settingsRef.current.readAloud) {
          reading = true
          tts.speak(reply.id, t, false)
        }
      }
      try {
        const final = await streamReply(history, settingsRef.current, onText, controller.signal)
        latest = final
        patchReply({ text: final, pending: false })
        if (!reading && settingsRef.current.readAloud && final) tts.speak(reply.id, final)
      } catch (error) {
        if (controller.signal.aborted) patchReply({ pending: false })
        else patchReply({ pending: false, error: error instanceof Error ? error.message : 'Something went wrong.' })
      } finally {
        // Let the voice finish what arrived (a no-op if reading was stopped).
        if (reading) tts.feed(reply.id, latest, true)
        if (abortRef.current === controller) {
          abortRef.current = null
          setBusy(false)
        }
      }
    },
    [activeId, conversations, setConversations, tts, updateConversation],
  )

  const recognition = useSpeechRecognition((transcript) => void send(transcript, 'voice'))

  const startListening = useCallback(() => {
    tts.stop() // Talking over Talk-GPT interrupts it.
    recognition.start()
  }, [recognition, tts])
  useEffect(() => {
    startListeningRef.current = startListening
  })

  // Space toggles the mic when focus isn't in a text field.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat || settingsOpen) return
      const el = e.target as HTMLElement
      if (el.closest('input, textarea, select, button, [contenteditable]')) return
      e.preventDefault()
      if (recognition.listening) recognition.stop()
      else if (recognition.supported && !busy) startListening()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, recognition, settingsOpen, startListening])

  // Keep the newest message in view.
  const lastText = active?.messages.at(-1)?.text
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [activeId, active?.messages.length, lastText])

  const newChat = () => {
    tts.stop()
    abortRef.current?.abort()
    setActiveId(null)
  }

  const selectChat = (id: string) => {
    tts.stop()
    setActiveId(id)
  }

  const hint =
    recognition.error ??
    tts.error ??
    (!activeModel(settings).apiKey
      ? `Add your ${PROVIDER_NAMES[settings.provider]} API key in Voice settings to start.`
      : recognition.listening
        ? 'Listening… stop talking or tap again to send.'
        : settings.readAloud
          ? 'Your words appear in chat. Replies are read aloud automatically.'
          : 'Your words appear in chat. Tap play on a reply to hear it.')

  return (
    <div className="flex h-full">
      <Sidebar
        conversations={conversations}
        activeId={activeId}
        onSelect={selectChat}
        onNewChat={newChat}
        onOpenSettings={() => setSettingsOpen(true)}
        voiceSummary={`${voiceName} · ${formatRate(settings.rate)}`}
      />

      <main className="flex min-w-0 flex-1 flex-col">
        <ChatHeader
          title={active?.title ?? 'New chat'}
          readAloud={settings.readAloud}
          modelPicker={
            <ModelPicker settings={settings} geminiModels={geminiModels.models} onChange={updateSettings} />
          }
          onReadAloudChange={(readAloud) => {
            if (!readAloud) tts.stop()
            updateSettings({ readAloud })
          }}
        />

        <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-6 pt-[26px] pb-5">
          {active && active.messages.length > 0 ? (
            <div className="mx-auto flex w-full max-w-[704px] flex-col gap-[23px]">
              {active.messages.map((m) =>
                m.role === 'user' ? (
                  <UserMessage key={m.id} message={m} />
                ) : (
                  <AssistantMessage
                    key={m.id}
                    message={m}
                    playback={tts.playback}
                    rate={settings.rate}
                    voiceName={voiceName}
                    onPlay={() =>
                      tts.playback.messageId === m.id && tts.playback.status === 'paused'
                        ? tts.resume()
                        : tts.speak(m.id, m.text)
                    }
                    onPause={tts.pause}
                    onRateChange={(rate) => updateSettings({ rate })}
                  />
                ),
              )}
            </div>
          ) : (
            <EmptyState />
          )}
        </div>

        <Composer
          listening={recognition.listening}
          interim={recognition.interim}
          canTalk={recognition.supported}
          busy={busy}
          hint={hint}
          onTalk={startListening}
          onStopTalking={recognition.stop}
          onSend={(text) => void send(text, 'text')}
        />
      </main>

      <SettingsDialog
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        onChange={updateSettings}
        voices={voices}
        kokoro={kokoro}
        geminiModels={geminiModels}
        onPreview={() => tts.speak('preview', `Hi, I’m Talk-GPT. This is how I sound at ${settings.rate} times speed.`)}
      />
    </div>
  )
}

function EmptyState() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
      <p className="text-lg font-semibold">What’s on your mind?</p>
      <p className="max-w-sm text-sm text-muted">
        Tap “Tap to talk” or press Space and just start speaking. Talk-GPT answers out loud.
      </p>
    </div>
  )
}

export default App
