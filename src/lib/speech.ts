export type PlaybackStatus = 'idle' | 'loading' | 'speaking' | 'paused'

export type Playback = {
  /** Id of the message being read (or paused), null when idle. */
  messageId: string | null
  status: PlaybackStatus
  /** Characters of the message already read, 0..text.length. */
  position: number
}

/** What both voice engines (browser and Kokoro) offer the UI. */
export type SpeechEngine = {
  playback: Playback
  error: string | null
  /** Starts reading. Pass done=false while the reply is still streaming in. */
  speak: (messageId: string, text: string, done?: boolean) => void
  /** Gives a reply that's being read more text as it streams in; ignored once reading stopped. */
  feed: (messageId: string, text: string, done: boolean) => void
  stop: () => void
  pause: () => void
  resume: () => void
}

export const idlePlayback: Playback = { messageId: null, status: 'idle', position: 0 }

export type Chunk = { start: number; text: string }

/**
 * Splits text into sentence-sized chunks. Short chunks start playing sooner,
 * avoid browsers cutting long utterances off, and let pause, resume and voice
 * changes restart from the current sentence.
 */
export function chunkText(text: string): Chunk[] {
  const chunks: Chunk[] = []
  const re = /[^.!?\n]+[.!?]*["”’)]*\s*|\n+/g
  let match: RegExpExecArray | null
  while ((match = re.exec(text))) {
    if (match[0].trim()) chunks.push({ start: match.index, text: match[0] })
  }
  return chunks
}

/** Index of the chunk containing character `position`, or chunks.length when past the end. */
export function chunkAt(chunks: Chunk[], position: number) {
  const index = chunks.findIndex((c) => c.start + c.text.length > position)
  return index === -1 ? chunks.length : index
}

/**
 * The next piece to read, starting at `start` (a chunk boundary, or a clause
 * boundary inside one). Returns null when nothing is ready: the text is all
 * read, or the rest is still streaming in (its last sentence may be unfinished).
 * With `quick`, a long sentence is cut after its first clause, so a voice that
 * has to generate audio first can start sooner.
 */
export function nextChunk(text: string, start: number, done: boolean, quick = false): Chunk | null {
  const chunks = chunkText(text)
  const index = chunkAt(chunks, start)
  const chunk = chunks[index]
  if (!chunk) return null
  const rest = start > chunk.start ? { start, text: chunk.text.slice(start - chunk.start) } : chunk
  const cut = quick ? clauseEnd(rest.text) : 0
  if (cut) return { start: rest.start, text: rest.text.slice(0, cut) }
  // The last sentence of an unfinished reply may still grow.
  if (!done && index === chunks.length - 1) return null
  return rest
}

/** Where the first clause of a long sentence ends, or 0 to keep it whole. */
function clauseEnd(text: string) {
  if (text.length <= 60) return 0
  // After a comma, semicolon, colon or dash, or before a joining word.
  const re = /[,;:\u2013\u2014]\s+|\s+(?=(?:and|but|or|so|because|when|while|which|that|where|if|although|though|since|until|after|before)\s)/gi
  let match: RegExpExecArray | null
  while ((match = re.exec(text))) {
    const end = match.index + match[0].length
    if (end >= 20 && text.length - end >= 15) return end
  }
  return 0
}

/** Rough spoken duration in seconds, used for the time readout. */
export function estimateDuration(text: string, rate: number) {
  const words = text.trim().split(/\s+/).filter(Boolean).length
  return words / (2.6 * rate)
}
