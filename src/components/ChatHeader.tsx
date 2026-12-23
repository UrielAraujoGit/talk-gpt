import type { ReactNode } from 'react'
import speaker from '../assets/icons/speaker.svg'
import { Toggle } from './Toggle'

type Props = {
  title: string
  readAloud: boolean
  onReadAloudChange: (on: boolean) => void
  modelPicker: ReactNode
}

export function ChatHeader({ title, readAloud, onReadAloudChange, modelPicker }: Props) {
  return (
    <header className="flex h-[72px] shrink-0 items-center justify-between gap-4 border-b border-line px-8">
      <div className="flex min-w-0 flex-col gap-0.5 font-semibold">
        <p className="text-[10px] leading-[14px] tracking-[1.5px] text-muted">VOICE CHAT</p>
        <h1 className="truncate text-lg leading-6">{title}</h1>
      </div>
      <div className="flex min-w-0 items-center gap-2">
        {modelPicker}
        <button
          type="button"
          role="switch"
          aria-checked={readAloud}
          onClick={() => onReadAloudChange(!readAloud)}
          className="flex shrink-0 items-center gap-[9px] rounded-3xl border border-[#322d40] bg-[#231d2f] px-2.5 py-[7px] text-xs leading-[18px] font-semibold text-accent"
        >
          <img src={speaker} width={16} height={16} alt="" />
          Read aloud
          <Toggle on={readAloud} />
        </button>
      </div>
    </header>
  )
}
