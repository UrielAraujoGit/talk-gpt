// Preloaded into child processes by scripts/talk.mjs (node --import).
// The launcher gives each child a stdin pipe; when the launcher dies for any
// reason, even SIGKILL, the pipe closes and the child exits instead of being orphaned.
process.stdin.on('end', () => process.exit(0))
process.stdin.resume()
