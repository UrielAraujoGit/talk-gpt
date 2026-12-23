const SPEEDS = [1, 1.25, 1.5, 2, 0.75]

export const nextSpeed = (rate: number) => SPEEDS[(SPEEDS.indexOf(rate) + 1) % SPEEDS.length] ?? 1
export const formatRate = (rate: number) => `${rate}×`

export const formatTime = (seconds: number) => {
  const s = Math.max(0, Math.round(seconds))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
