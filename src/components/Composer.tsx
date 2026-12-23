import { useState, type FormEvent } from 'react'
import arrowUp from '../assets/icons/arrow-up.svg'
import microphone from '../assets/icons/microphone.svg'

type Props = {
  listening: boolean
  interim: string
  canTalk: boolean
  busy: boolean
  hint: string
  onTalk: () => void
  onStopTalking: () => void
  onSend: (text: string) => void
}

export function Composer({ listening, interim, canTalk, busy, hint, onTalk, onStopTalking, onSend }: Props) {
  const [draft, setDraft] = useState('')

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const text = draft.trim()
    if (!text || busy) return
    onSend(text)
    setDraft('')
  }

  return (
    <div className="flex min-h-[144px] shrink-0 items-center justify-center px-6">
      <div className="flex w-full max-w-[704px] flex-col items-center gap-[9px]">
        <form
          onSubmit={submit}
          className={`flex w-full items-center gap-2.5 rounded-2xl border bg-[#1c1924] py-[9px] pr-2.5 pl-4 transition-colors ${
            listening ? 'border-accent' : 'border-[#3d344a] focus-within:border-[#5a4d6c]'
          }`}
        >
          <input
            value={listening ? interim : draft}
            onChange={(e) => setDraft(e.target.value)}
            readOnly={listening}
            placeholder={listening ? 'Listening…' : 'Ask a follow-up…'}
            aria-label="Message"
            className="min-w-0 flex-1 bg-transparent text-sm leading-[21px] text-ink outline-none placeholder:text-[#b5adc4]"
          />
          <button
            type="submit"
            disabled={!draft.trim() || busy || listening}
            aria-label="Send typed message"
            className="flex size-10 shrink-0 items-center justify-center rounded-[9px] bg-[#2b2537] transition-opacity disabled:opacity-50"
          >
            <img src={arrowUp} width={16} height={16} alt="" />
          </button>
          <button
            type="button"
            onClick={listening ? onStopTalking : onTalk}
            disabled={!canTalk || (busy && !listening)}
            title={canTalk ? 'Shortcut: Space' : 'Speech recognition isn’t supported in this browser. Try Chrome or Edge.'}
            className="relative flex h-10 shrink-0 items-center gap-[7px] rounded-[10px] bg-accent px-[13px] text-[13px] leading-[19px] font-semibold whitespace-nowrap text-accent-ink transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {listening && <span className="absolute inset-0 animate-ping rounded-[10px] bg-accent opacity-30" />}
            <img src={microphone} width={17} height={17} alt="" />
            {listening ? 'Tap to send' : 'Tap to talk'}
          </button>
        </form>
        <p className="text-center text-[11px] leading-[17px] text-muted" aria-live="polite">
          {hint}
        </p>
      </div>
    </div>
  )
}
