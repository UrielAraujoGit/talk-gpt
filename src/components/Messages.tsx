import microphoneSmall from '../assets/icons/microphone-small.svg'
import waveformAssistant from '../assets/icons/waveform-assistant.svg'
import type { Playback } from '../lib/speech'
import type { ChatMessage } from '../types'
import { PlaybackBar } from './PlaybackBar'

export function UserMessage({ message }: { message: ChatMessage }) {
  return (
    <div className="flex w-full justify-end">
      <div className="flex max-w-[85%] flex-col gap-1.5 rounded-[14px] border border-[#352d42] bg-[#24202e] px-[15px] py-[11px]">
        <div className="flex items-center gap-[5px] text-[11px] leading-[15px] font-semibold text-accent">
          {message.source === 'voice' && <img src={microphoneSmall} width={13} height={13} alt="" />}
          You · {message.source === 'voice' ? 'Voice message' : 'Typed message'}
        </div>
        <p className="text-sm leading-[21px] whitespace-pre-wrap">{message.text}</p>
      </div>
    </div>
  )
}

type AssistantProps = {
  message: ChatMessage
  playback: Playback
  rate: number
  voiceName: string
  onPlay: () => void
  onPause: () => void
  onRateChange: (rate: number) => void
}

export function AssistantMessage({ message, playback, rate, voiceName, onPlay, onPause, onRateChange }: AssistantProps) {
  const isCurrent = playback.messageId === message.id
  const thinking = message.pending && !message.text

  return (
    <div className="flex w-full flex-col gap-[13px]">
      <div className="flex items-center gap-2.5">
        <div className="flex size-[34px] items-center justify-center rounded-[11px] border border-[#433454] bg-[#302442]">
          <img src={waveformAssistant} width={19} height={19} alt="" className={thinking ? 'animate-pulse' : ''} />
        </div>
        <p className="text-[15px] leading-[22px] font-semibold">Talk-GPT</p>
        {message.model && <span className="truncate text-xs text-muted">{message.model}</span>}
        {thinking && <span className="text-xs text-muted">Thinking…</span>}
      </div>

      {message.text && !message.pending && (
        <PlaybackBar
          text={message.text}
          status={isCurrent ? playback.status : 'idle'}
          position={isCurrent ? playback.position : 0}
          rate={rate}
          voiceName={voiceName}
          onPlay={onPlay}
          onPause={onPause}
          onRateChange={onRateChange}
        />
      )}

      {message.text && <p className="text-[15px] leading-6 whitespace-pre-wrap text-body">{message.text}</p>}

      {message.error && (
        <p role="alert" className="rounded-[10px] border border-[#5a2d3c] bg-[#2a1820] px-3 py-2 text-sm text-[#ffb4c4]">
          {message.error}
        </p>
      )}
    </div>
  )
}
