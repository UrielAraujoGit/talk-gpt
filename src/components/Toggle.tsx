import toggleOn from '../assets/icons/toggle-on.svg'

/** Visual-only switch; the parent element carries the switch role. */
export function Toggle({ on }: { on: boolean }) {
  if (on) return <img src={toggleOn} width={25} height={14} alt="" />
  return (
    <span aria-hidden className="relative block h-[14px] w-[25px] shrink-0 rounded-full bg-[#3d344a]">
      <span className="absolute top-[2px] left-[2px] size-[10px] rounded-full bg-muted" />
    </span>
  )
}
