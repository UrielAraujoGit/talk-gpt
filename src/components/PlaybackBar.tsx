import pause from '../assets/icons/pause.svg'
import { estimateDuration, type PlaybackStatus } from '../lib/speech'
import { formatRate, formatTime, nextSpeed } from '../lib/format'

// Bar heights from the design's waveform.
const BARS = [
  5, 9, 14, 20, 11, 26, 18, 10, 22, 29, 16, 11, 20, 14, 8, 13, 24, 30, 20, 12, 18, 26, 32, 21, 15, 23, 14, 9, 17, 24,
  30, 16, 10, 21, 27, 13, 8, 17, 13, 7, 14, 24, 17, 11, 20, 13, 8, 5,
]

type Props = {
  text: string
  status: PlaybackStatus
  /** Characters already read. */
  position: number
  rate: number
  voiceName: string
  onPlay: () => void
  onPause: () => void
  onRateChange: (rate: number) => void
}

function PlayIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden>
      <path d="M6 4.5v9l7.5-4.5L6 4.5Z" stroke="#211631" strokeWidth="1.35" strokeLinejoin="round" />
    </svg>
  )
}

export function PlaybackBar({ text, status, position, rate, voiceName, onPlay, onPause, onRateChange }: Props) {
  const progress = text.length ? Math.min(1, position / text.length) : 0
  const duration = estimateDuration(text, rate)
  const playedBars = Math.round(progress * BARS.length)
  // While audio is being generated the button still pauses (cancels) it.
  const speaking = status === 'speaking' || status === 'loading'

  const label =
    status === 'loading' ? 'Preparing voice…' : speaking ? 'Reading aloud' : status === 'paused' ? 'Paused' : 'Listen to reply'

  return (
    <div className="flex w-full items-center gap-[13px] rounded-[14px] border border-[#423451] bg-[#231c30] px-[13px] py-2.5">
      <button
        type="button"
        onClick={speaking ? onPause : onPlay}
        aria-label={speaking ? 'Pause reading' : 'Read reply aloud'}
        className="flex size-10 shrink-0 items-center justify-center rounded-[11px] bg-accent transition-opacity hover:opacity-90"
      >
        {speaking ? <img src={pause} width={18} height={18} alt="" /> : <PlayIcon />}
      </button>

      <div className="flex w-[119px] shrink-0 flex-col gap-0.5 whitespace-nowrap">
        <p className="text-[13px] leading-[18px] font-semibold">{label}</p>
        <p className="truncate text-[11px] leading-[15px] text-muted">{voiceName} voice</p>
      </div>

      <div
        className="hidden min-w-0 flex-1 items-center justify-center gap-[3px] overflow-hidden sm:flex"
        role="progressbar"
        aria-label="Reading progress"
        aria-valuenow={Math.round(progress * 100)}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        {BARS.map((h, i) => (
          <span
            key={i}
            className={`w-[3px] shrink-0 rounded-[2px] transition-colors ${i < playedBars ? 'bg-accent' : 'bg-[#655577]'}`}
            style={{ height: h }}
          />
        ))}
      </div>

      <p className="ml-auto shrink-0 text-[11px] leading-4 font-medium whitespace-nowrap text-body tabular-nums">
        {formatTime(progress * duration)} / {formatTime(duration)}
      </p>

      <button
        type="button"
        onClick={() => onRateChange(nextSpeed(rate))}
        aria-label={`Playback speed ${formatRate(rate)}. Change speed`}
        className="shrink-0 rounded-lg border border-[#4a3b5b] bg-[#322741] px-2.5 py-[5px] text-xs leading-4 font-semibold text-accent transition-colors hover:bg-[#3a2e4b]"
      >
        {formatRate(rate)}
      </button>
    </div>
  )
}
