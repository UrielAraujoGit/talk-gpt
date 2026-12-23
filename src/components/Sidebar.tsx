import chatBubble from '../assets/icons/chat-bubble.svg'
import chatBubbleActive from '../assets/icons/chat-bubble-active.svg'
import chevronRight from '../assets/icons/chevron-right.svg'
import headphones from '../assets/icons/headphones.svg'
import plus from '../assets/icons/plus.svg'
import waveformBrand from '../assets/icons/waveform-brand.svg'
import type { Conversation } from '../types'

type Props = {
  conversations: Conversation[]
  activeId: string | null
  onSelect: (id: string) => void
  onNewChat: () => void
  onOpenSettings: () => void
  voiceSummary: string
}

export function Sidebar({ conversations, activeId, onSelect, onNewChat, onOpenSettings, voiceSummary }: Props) {
  return (
    <aside className="hidden w-[232px] shrink-0 flex-col justify-between gap-6 border-r border-line bg-panel px-[18px] py-[22px] md:flex">
      <div className="flex min-h-0 flex-col gap-[25px]">
        <div className="flex items-center gap-2.5 pl-1">
          <div className="flex size-[34px] items-center justify-center rounded-[11px] bg-accent">
            <img src={waveformBrand} width={20} height={20} alt="" />
          </div>
          <p className="text-2xl leading-[30px] font-bold tracking-[-1.15px]">Talk-GPT</p>
        </div>

        <nav className="flex min-h-0 flex-col gap-[22px]" aria-label="Conversations">
          <button
            type="button"
            onClick={onNewChat}
            className="flex w-full items-center gap-[9px] rounded-[10px] border border-[#322d40] bg-[#24202f] px-3 py-2.5 text-[13px] leading-5 font-semibold transition-colors hover:bg-[#2a2537]"
          >
            <img src={plus} width={18} height={18} alt="" />
            New chat
          </button>

          <div className="flex min-h-0 flex-col gap-[5px]">
            <p className="text-[10px] leading-4 font-semibold tracking-[1.35px] text-muted">RECENT CHATS</p>
            <ul className="flex min-h-0 flex-col gap-[5px] overflow-y-auto">
              {conversations.map((c) => {
                const active = c.id === activeId
                return (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => onSelect(c.id)}
                      aria-current={active ? 'page' : undefined}
                      className={`flex w-full items-center gap-2 rounded-lg px-[9px] py-2 text-left text-xs leading-[19px] transition-colors ${
                        active ? 'bg-[#2c243b] font-medium text-accent' : 'text-soft hover:bg-[#1f1c27]'
                      }`}
                    >
                      <img src={active ? chatBubbleActive : chatBubble} width={16} height={16} alt="" />
                      <span className="truncate">{c.title}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>
        </nav>
      </div>

      <button
        type="button"
        onClick={onOpenSettings}
        className="flex w-full items-center gap-2.5 rounded-[10px] border border-[#302a3c] bg-[#1c1924] p-2.5 text-left transition-colors hover:bg-[#221e2c]"
      >
        <div className="flex size-[30px] shrink-0 items-center justify-center rounded-lg bg-[#302541]">
          <img src={headphones} width={17} height={17} alt="" />
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="text-xs leading-[17px] font-semibold">Voice settings</span>
          <span className="truncate text-[11px] leading-4 text-muted">{voiceSummary}</span>
        </div>
        <img src={chevronRight} width={14} height={14} alt="" />
      </button>
    </aside>
  )
}
