// Local Kokoro text-to-speech server.
//
// Speaks the same API shape as Kokoro-FastAPI / OpenAI's speech endpoint:
//   GET  /health            -> { status: "loading" | "ready" | "error" }
//   GET  /v1/audio/voices   -> { voices: [{ id, name, language, gender }] }
//   POST /v1/audio/speech   { input, voice, speed } -> audio/wav
//
// Run it on its own with `npm run tts`, or together with the web app via `npm run talk`.

import { createServer } from 'node:http'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { env } from '@huggingface/transformers'
import { KokoroTTS } from 'kokoro-js'

const PORT = Number(process.env.KOKORO_PORT ?? 8880)
const HOST = process.env.KOKORO_HOST ?? '127.0.0.1'
const MODEL_ID = 'onnx-community/Kokoro-82M-v1.0-ONNX'
// fp32 is about 3x faster than q8 on CPU (bigger download, ~325 MB, cached once).
const DTYPE = process.env.KOKORO_DTYPE ?? 'fp32'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
env.cacheDir = join(root, '.cache', 'models')

const log = (...args) => console.log('[kokoro]', ...args)

let tts = null
let status = 'loading'
let loadError = null

log(`Loading ${MODEL_ID} (${DTYPE}). The first run downloads the model, which can take a minute…`)
const started = Date.now()
KokoroTTS.from_pretrained(MODEL_ID, { dtype: DTYPE, device: 'cpu' })
  .then((model) => {
    tts = model
    status = 'ready'
    log(`Model ready in ${((Date.now() - started) / 1000).toFixed(1)}s.`)
  })
  .catch((error) => {
    status = 'error'
    loadError = String(error?.message ?? error)
    log('Failed to load the model:', loadError)
  })

// Generate one request at a time; parallel runs just compete for the CPU.
let queue = Promise.resolve()
const enqueue = (job) => {
  const run = queue.then(job, job)
  queue = run.catch(() => {})
  return run
}

const send = (res, code, body, headers = {}) => {
  const isBuffer = Buffer.isBuffer(body)
  res.writeHead(code, {
    'Content-Type': isBuffer ? 'audio/wav' : 'application/json',
    ...headers,
  })
  res.end(isBuffer ? body : JSON.stringify(body))
}

const readJson = (req) =>
  new Promise((resolve, reject) => {
    let data = ''
    req.on('data', (chunk) => {
      data += chunk
      if (data.length > 100_000) reject(new Error('Request too large'))
    })
    req.on('end', () => {
      try {
        resolve(JSON.parse(data || '{}'))
      } catch {
        reject(new Error('Invalid JSON'))
      }
    })
    req.on('error', reject)
  })

const server = createServer(async (req, res) => {
  // The web app runs on another port, so allow cross-origin requests.
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
  if (req.method === 'OPTIONS') return res.writeHead(204).end()

  const url = new URL(req.url ?? '/', 'http://localhost')

  if (req.method === 'GET' && url.pathname === '/health') {
    return send(res, 200, { status, error: loadError })
  }

  if (req.method === 'GET' && url.pathname === '/v1/audio/voices') {
    if (!tts) return send(res, 503, { error: 'Model is still loading' })
    const voices = Object.entries(tts.voices).map(([id, v]) => ({
      id,
      name: v.name,
      language: v.language,
      gender: v.gender,
    }))
    return send(res, 200, { voices })
  }

  if (req.method === 'POST' && url.pathname === '/v1/audio/speech') {
    if (!tts) return send(res, 503, { error: status === 'error' ? loadError : 'Model is still loading' })
    let body
    try {
      body = await readJson(req)
    } catch (error) {
      return send(res, 400, { error: error.message })
    }
    const input = typeof body.input === 'string' ? body.input.trim() : ''
    if (!input) return send(res, 400, { error: '`input` is required' })
    const voice = typeof body.voice === 'string' && body.voice in tts.voices ? body.voice : 'af_heart'
    const speed = Number(body.speed) > 0 ? Number(body.speed) : 1

    let aborted = false
    res.on('close', () => (aborted = !res.writableFinished))
    try {
      const wav = await enqueue(async () => {
        if (aborted) return null // The app stopped wanting this sentence.
        const audio = await tts.generate(input, { voice, speed })
        return Buffer.from(audio.toWav())
      })
      if (wav && !aborted) send(res, 200, wav)
    } catch (error) {
      log('Generation failed:', error)
      if (!res.headersSent) send(res, 500, { error: 'Speech generation failed' })
    }
    return
  }

  send(res, 404, { error: 'Not found' })
})

server.listen(PORT, HOST, () => log(`Listening on http://${HOST}:${PORT}`))
server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') log(`Port ${PORT} is already in use. Is another Kokoro server running?`)
  else log(error)
  process.exit(1)
})

const shutdown = () => {
  server.close()
  process.exit(0)
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
