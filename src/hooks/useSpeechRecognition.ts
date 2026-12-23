import { useCallback, useEffect, useRef, useState } from 'react'

// The Web Speech API's recognition half isn't in TypeScript's DOM types.
type RecognitionResultList = ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>
interface Recognition extends EventTarget {
  lang: string
  continuous: boolean
  interimResults: boolean
  start(): void
  stop(): void
  abort(): void
  onresult: ((e: { resultIndex: number; results: RecognitionResultList }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
}
type RecognitionConstructor = new () => Recognition

const Recognition: RecognitionConstructor | undefined =
  typeof window === 'undefined'
    ? undefined
    : ((window as unknown as Record<string, RecognitionConstructor | undefined>).SpeechRecognition ??
      (window as unknown as Record<string, RecognitionConstructor | undefined>).webkitSpeechRecognition)

const ERRORS: Record<string, string> = {
  'not-allowed': 'Microphone access was blocked. Allow it in your browser to talk.',
  'service-not-allowed': 'Speech recognition isn’t available in this browser.',
  'audio-capture': 'No microphone was found.',
  network: 'Speech recognition needs an internet connection.',
}

/**
 * Listens for one spoken message. `onFinal` gets the transcript once the
 * speaker stops talking.
 */
export function useSpeechRecognition(onFinal: (transcript: string) => void) {
  const [listening, setListening] = useState(false)
  const [interim, setInterim] = useState('')
  const [error, setError] = useState<string | null>(null)
  const recognition = useRef<Recognition | null>(null)
  const onFinalRef = useRef(onFinal)
  useEffect(() => {
    onFinalRef.current = onFinal
  })

  const start = useCallback(() => {
    if (!Recognition || recognition.current) return
    const r = new Recognition()
    r.lang = navigator.language
    r.continuous = false
    r.interimResults = true

    let finalText = ''
    r.onresult = (e) => {
      let pending = ''
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const result = e.results[i]
        if (result.isFinal) finalText += result[0].transcript
        else pending += result[0].transcript
      }
      setInterim((finalText + pending).trim())
    }
    r.onerror = (e) => {
      if (e.error !== 'no-speech' && e.error !== 'aborted') setError(ERRORS[e.error] ?? 'Couldn’t hear that. Try again.')
    }
    r.onend = () => {
      recognition.current = null
      setListening(false)
      setInterim('')
      const text = finalText.trim()
      if (text) onFinalRef.current(text)
    }

    recognition.current = r
    setError(null)
    setInterim('')
    setListening(true)
    r.start()
  }, [])

  /** Stops listening and sends what was heard so far. */
  const stop = useCallback(() => recognition.current?.stop(), [])

  useEffect(() => () => recognition.current?.abort(), [])

  return { supported: Boolean(Recognition), listening, interim, error, start, stop }
}
