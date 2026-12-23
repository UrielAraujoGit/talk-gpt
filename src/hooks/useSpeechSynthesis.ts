import { useCallback, useEffect, useRef, useState } from 'react'
import { chunkAt, chunkText, idlePlayback, nextChunk, type Playback, type SpeechEngine } from '../lib/speech'

const supported = typeof window !== 'undefined' && 'speechSynthesis' in window

export function useVoices() {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() =>
    supported ? speechSynthesis.getVoices() : [],
  )
  useEffect(() => {
    if (!supported) return
    const update = () => setVoices(speechSynthesis.getVoices())
    speechSynthesis.addEventListener('voiceschanged', update)
    return () => speechSynthesis.removeEventListener('voiceschanged', update)
  }, [])
  return voices
}

/** Reads text aloud with the browser's built-in voices (Web Speech API). */
export function useSpeechSynthesis(options: {
  voice: SpeechSynthesisVoice | undefined
  rate: number
  onFinished?: (messageId: string) => void
}): SpeechEngine {
  const [playback, setPlayback] = useState<Playback>(idlePlayback)

  // Each run gets a token so callbacks from cancelled utterances are ignored.
  const runToken = useRef(0)
  const current = useRef<{
    messageId: string
    text: string
    /** False while the reply is still streaming in. */
    done: boolean
    position: number
    /** Set while caught up with a streaming reply: call it when more text arrives. */
    waiting: (() => void) | null
  } | null>(null)
  const optionsRef = useRef(options)
  useEffect(() => {
    optionsRef.current = options
  })

  const run = useCallback((messageId: string, text: string, done: boolean, from: number) => {
    if (!supported) return
    const token = ++runToken.current
    speechSynthesis.cancel()

    // Start at the beginning of the sentence containing `from`.
    const all = chunkText(text)
    let nextStart = all[chunkAt(all, from)]?.start ?? text.length

    const state = { messageId, text, done, position: from, waiting: null as (() => void) | null }
    current.current = state
    setPlayback({ messageId, status: 'speaking', position: from })

    const speakNext = () => {
      if (token !== runToken.current) return
      const chunk = nextChunk(state.text, nextStart, state.done)
      if (!chunk) {
        if (state.done) {
          current.current = null
          setPlayback(idlePlayback)
          optionsRef.current.onFinished?.(messageId)
        } else {
          // Caught up with the reply as it streams in; carry on when more arrives.
          state.waiting = () => {
            state.waiting = null
            speakNext()
          }
          setPlayback({ messageId, status: 'loading', position: state.position })
        }
        return
      }
      const utterance = new SpeechSynthesisUtterance(chunk.text)
      const { voice, rate } = optionsRef.current
      if (voice) {
        utterance.voice = voice
        utterance.lang = voice.lang
      }
      utterance.rate = rate

      const end = chunk.start + chunk.text.length
      const setPosition = (position: number) => {
        if (token !== runToken.current || current.current !== state) return
        state.position = position
        setPlayback({ messageId, status: 'speaking', position })
      }
      setPosition(Math.max(from, chunk.start))
      utterance.onboundary = (e) => setPosition(chunk.start + e.charIndex)
      utterance.onend = () => {
        setPosition(end)
        nextStart = end
        speakNext()
      }
      utterance.onerror = (e) => {
        if (e.error === 'interrupted' || e.error === 'canceled') return
        nextStart = end
        speakNext()
      }
      speechSynthesis.speak(utterance)
    }
    speakNext()
  }, [])

  const speak = useCallback(
    (messageId: string, text: string, done = true) => run(messageId, text, done, 0),
    [run],
  )

  const feed = useCallback((messageId: string, text: string, done: boolean) => {
    const now = current.current
    if (!now || now.messageId !== messageId) return
    now.text = text
    now.done = done
    now.waiting?.()
  }, [])

  const stop = useCallback(() => {
    runToken.current++
    current.current = null
    if (supported) speechSynthesis.cancel()
    setPlayback(idlePlayback)
  }, [])

  const pause = useCallback(() => {
    const now = current.current
    if (!now) return
    runToken.current++
    now.waiting = null
    if (supported) speechSynthesis.cancel()
    setPlayback({ messageId: now.messageId, status: 'paused', position: now.position })
  }, [])

  const resume = useCallback(() => {
    const now = current.current
    if (now) run(now.messageId, now.text, now.done, now.position)
  }, [run])

  // Restart the current sentence when the voice or speed changes mid-read.
  const { voice, rate } = options
  useEffect(() => {
    const now = current.current
    if (now && playback.status === 'speaking') run(now.messageId, now.text, now.done, now.position)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voice, rate])

  useEffect(() => () => void (supported && speechSynthesis.cancel()), [])

  return { playback, error: null, speak, feed, stop, pause, resume }
}
