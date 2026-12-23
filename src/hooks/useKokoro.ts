import { useCallback, useEffect, useRef, useState } from 'react'
import { chunkAt, chunkText, idlePlayback, nextChunk, type Playback, type SpeechEngine } from '../lib/speech'

export type KokoroVoice = { id: string; name: string; language?: string; gender?: string }
export type KokoroStatus = 'checking' | 'offline' | 'loading' | 'ready' | 'error'

/**
 * Watches the local Kokoro server: whether it's up, whether the model has
 * loaded, and which voices it offers. While enabled, it polls until the model
 * is ready and loads the voice list once. After that it only checks again
 * when asked (`recheck`, e.g. after a failed request) or when the tab regains
 * focus, in case the server was restarted.
 */
export function useKokoroServer(url: string, enabled: boolean) {
  const [status, setStatus] = useState<KokoroStatus>('checking')
  const [voices, setVoices] = useState<KokoroVoice[]>([])
  const [checks, setChecks] = useState(0)
  const recheck = useCallback(() => setChecks((n) => n + 1), [])

  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    let timer: ReturnType<typeof setTimeout>

    const check = async () => {
      let next: KokoroStatus = 'offline'
      try {
        const res = await fetch(`${url}/health`, { signal: AbortSignal.timeout(2000) })
        const body = (await res.json()) as { status?: string }
        // Our server says "ready"; Kokoro-FastAPI says "healthy".
        next = body.status === 'ready' || body.status === 'healthy' ? 'ready' : body.status === 'error' ? 'error' : 'loading'
        if (next === 'ready') {
          const v = await fetch(`${url}/v1/audio/voices`).then((r) => r.json() as Promise<{ voices: (string | KokoroVoice)[] }>)
          if (!cancelled) setVoices(v.voices.map((x) => (typeof x === 'string' ? { id: x, name: x } : x)))
        }
      } catch {
        next = 'offline'
      }
      if (cancelled) return
      setStatus(next)
      // Keep checking until the model is ready (or failed to load), then stop.
      if (next === 'offline' || next === 'loading') timer = setTimeout(check, 2_000)
    }
    void check()
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [url, enabled, checks])

  // Coming back to the tab is a good moment to notice a restarted server.
  useEffect(() => {
    if (!enabled) return
    window.addEventListener('focus', recheck)
    return () => window.removeEventListener('focus', recheck)
  }, [enabled, recheck])

  return { status, voices, recheck }
}

const MAX_CACHED = 40

/** What's being read right now. */
type Reading = {
  messageId: string
  text: string
  /** False while the reply is still streaming in. */
  done: boolean
  position: number
  paused: boolean
  /** True once the current sentence's audio is in the player. */
  loaded: boolean
  /** Set while caught up with a streaming reply: call it when more text arrives. */
  waiting: (() => void) | null
  /** Starts generating the next sentences ahead of time. */
  prefetch: (() => void) | null
}

/**
 * Reads text aloud through the local Kokoro server, one sentence at a time.
 * The next sentences are generated while the current one plays.
 */
export function useKokoroSpeech(options: {
  url: string
  voice: string
  rate: number
  onFinished?: (messageId: string) => void
}): SpeechEngine {
  const [playback, setPlayback] = useState<Playback>(idlePlayback)
  const [error, setError] = useState<string | null>(null)

  const optionsRef = useRef(options)
  useEffect(() => {
    optionsRef.current = options
  })

  const audioRef = useRef<HTMLAudioElement | null>(null)
  const getAudio = () => (audioRef.current ??= new Audio())

  // Generated sentences, keyed by server + voice + text, as object URLs.
  const cache = useRef(new Map<string, Promise<string>>())

  const runToken = useRef(0)
  const controller = useRef<AbortController | null>(null)
  const current = useRef<Reading | null>(null)

  const fetchChunk = useCallback((text: string, signal: AbortSignal) => {
    const { url, voice } = optionsRef.current
    const input = text.trim()
    const key = `${url}|${voice}|${input}`
    const hit = cache.current.get(key)
    if (hit) return hit

    const request = fetch(`${url}/v1/audio/speech`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: 'kokoro', input, voice, speed: 1, response_format: 'wav' }),
      signal,
    }).then(async (res) => {
      if (res.status === 503) throw new Error('The local voice model is still loading. Try again in a moment.')
      if (!res.ok) throw new Error(`The local voice server returned an error (${res.status}).`)
      return URL.createObjectURL(await res.blob())
    })
    request.catch(() => cache.current.delete(key))
    cache.current.set(key, request)

    // Forget the oldest sentences once the cache is full.
    while (cache.current.size > MAX_CACHED) {
      const [oldKey, oldUrl] = cache.current.entries().next().value!
      cache.current.delete(oldKey)
      void oldUrl.then(URL.revokeObjectURL, () => {})
    }
    return request
  }, [])

  const stop = useCallback(() => {
    runToken.current++
    controller.current?.abort()
    current.current = null
    const audio = audioRef.current
    if (audio) {
      audio.pause()
      audio.removeAttribute('src')
    }
    setPlayback(idlePlayback)
  }, [])

  const run = useCallback(
    (messageId: string, text: string, done: boolean, from: number) => {
      const token = ++runToken.current
      controller.current?.abort()
      const abort = new AbortController()
      controller.current = abort
      const audio = getAudio()
      audio.pause()
      setError(null)

      // Start at the beginning of the sentence containing `from`.
      const all = chunkText(text)
      let nextStart = all[chunkAt(all, from)]?.start ?? text.length
      const state: Reading = { messageId, text, done, position: from, paused: false, loaded: false, waiting: null, prefetch: null }
      current.current = state
      setPlayback({ messageId, status: 'loading', position: from })
      // The first piece of a run is kept short so the voice starts quickly.
      let quick = true

      const live = () => token === runToken.current && current.current === state

      const update = (position: number) => {
        if (!live()) return
        state.position = position
        setPlayback({ messageId, status: state.paused ? 'paused' : 'speaking', position })
      }

      const playNext = async () => {
        if (!live()) return
        const chunk = nextChunk(state.text, nextStart, state.done, quick)
        if (!chunk) {
          if (state.done) {
            current.current = null
            setPlayback(idlePlayback)
            optionsRef.current.onFinished?.(messageId)
          } else {
            // Caught up with the reply as it streams in; carry on when more arrives.
            quick = true
            state.waiting = () => {
              state.waiting = null
              void playNext()
            }
            setPlayback({ messageId, status: state.paused ? 'paused' : 'loading', position: state.position })
          }
          return
        }
        quick = false
        state.loaded = false
        const request = fetchChunk(chunk.text, abort.signal)

        // Generate the next two pieces while this one plays (again as more text streams in).
        const end = chunk.start + chunk.text.length
        state.prefetch = () => {
          let start = end
          for (let i = 0; i < 2; i++) {
            const next = nextChunk(state.text, start, state.done)
            if (!next) break
            fetchChunk(next.text, abort.signal).catch(() => {})
            start = next.start + next.text.length
          }
        }
        state.prefetch()

        let src: string
        try {
          src = await request
        } catch (e) {
          if (!live()) return
          const message =
            e instanceof TypeError
              ? 'Couldn’t reach the local voice server. Start the app with “npm run talk”, or switch the voice engine to Web in settings.'
              : e instanceof Error
                ? e.message
                : 'The local voice failed.'
          setError(message)
          stop()
          return
        }
        if (!live()) return

        audio.src = src
        audio.playbackRate = optionsRef.current.rate
        audio.ontimeupdate = () => {
          if (Number.isFinite(audio.duration) && audio.duration > 0) {
            update(chunk.start + Math.min(1, audio.currentTime / audio.duration) * chunk.text.length)
          }
        }
        audio.onended = () => {
          if (!live()) return
          update(end)
          nextStart = end
          void playNext()
        }
        state.loaded = true
        update(Math.max(from, chunk.start))
        if (state.paused) return
        try {
          await audio.play()
        } catch {
          // Autoplay blocked: show as paused so a tap on play continues.
          if (live()) {
            state.paused = true
            update(state.position)
          }
        }
      }
      void playNext()
    },
    [fetchChunk, stop],
  )

  const speak = useCallback(
    (messageId: string, text: string, done = true) => run(messageId, text, done, 0),
    [run],
  )

  const feed = useCallback((messageId: string, text: string, done: boolean) => {
    const now = current.current
    if (!now || now.messageId !== messageId) return
    now.text = text
    now.done = done
    if (now.waiting) now.waiting()
    else now.prefetch?.()
  }, [])

  const pause = useCallback(() => {
    const now = current.current
    if (!now) return
    now.paused = true
    audioRef.current?.pause()
    setPlayback({ messageId: now.messageId, status: 'paused', position: now.position })
  }, [])

  const resume = useCallback(() => {
    const now = current.current
    if (!now) return
    now.paused = false
    if (now.loaded) {
      void audioRef.current?.play()
      setPlayback({ messageId: now.messageId, status: 'speaking', position: now.position })
    } else {
      // Still generating (or waiting for text); it plays as soon as it's ready.
      setPlayback({ messageId: now.messageId, status: 'loading', position: now.position })
    }
  }, [])

  // Speed changes apply instantly; voice or server changes restart the sentence.
  const { rate, voice, url } = options
  useEffect(() => {
    if (audioRef.current) audioRef.current.playbackRate = rate
  }, [rate])
  useEffect(() => {
    const now = current.current
    if (now && !now.paused) run(now.messageId, now.text, now.done, now.position)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voice, url])

  useEffect(() => () => stop(), [stop])

  return { playback, error, speak, feed, stop, pause, resume }
}
