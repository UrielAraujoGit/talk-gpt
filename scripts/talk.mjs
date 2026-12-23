// `npm run talk`: starts the web app (Vite) and the local Kokoro TTS server
// together. Stopping this process (Ctrl+C, closing the terminal, kill) stops both.

import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

const colors = { web: '\x1b[35m', kokoro: '\x1b[36m' }
const reset = '\x1b[0m'

/** Prefixes each line of a child's output with its name. */
function pipeOutput(name, stream, target) {
  const prefix = `${colors[name]}[${name}]${reset} `
  createInterface({ input: stream }).on('line', (line) => {
    // The Kokoro server already prefixes its own lines.
    target.write(line.startsWith(`[${name}]`) ? `${colors[name]}${line}${reset}\n` : prefix + line + '\n')
  })
}

const children = new Map()

function start(name, args) {
  const preload = join(root, 'scripts', 'exit-with-parent.mjs')
  const child = spawn(process.execPath, ['--import', preload, ...args], {
    cwd: root,
    // stdin is a pipe: if this launcher dies, the pipe closes and the child notices.
    stdio: ['pipe', 'pipe', 'pipe'],
    env: { ...process.env, FORCE_COLOR: '1' },
  })
  pipeOutput(name, child.stdout, process.stdout)
  pipeOutput(name, child.stderr, process.stderr)
  child.on('exit', (code, signal) => {
    children.delete(name)
    if (!shuttingDown) {
      console.log(`${colors[name]}[${name}]${reset} exited (${signal ?? code}). Stopping everything.`)
      shutdown(code ?? 1)
    }
  })
  children.set(name, child)
}

let shuttingDown = false
function shutdown(exitCode = 0) {
  if (shuttingDown) return
  shuttingDown = true
  for (const child of children.values()) child.kill('SIGTERM')

  // Force-kill anything still alive after 3 seconds.
  const force = setTimeout(() => {
    for (const child of children.values()) child.kill('SIGKILL')
    process.exit(exitCode)
  }, 3000)
  force.unref()

  const waitForAll = () => (children.size === 0 ? process.exit(exitCode) : setTimeout(waitForAll, 50))
  waitForAll()
}

for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => shutdown(0))
process.on('exit', () => {
  for (const child of children.values()) child.kill('SIGKILL')
})

start('kokoro', [join(root, 'scripts', 'kokoro-server.mjs')])
start('web', [join(root, 'node_modules', 'vite', 'bin', 'vite.js'), ...process.argv.slice(2)])
