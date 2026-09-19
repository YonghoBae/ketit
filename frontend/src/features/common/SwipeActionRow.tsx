import { useRef, useState, type ReactNode, type TouchEvent } from 'react'

type Props = {
  actionLabel: string
  accessibleLabel: string
  disabled?: boolean
  onAction: () => void
  children: ReactNode
}

export default function SwipeActionRow({ actionLabel, accessibleLabel, disabled = false, onAction, children }: Props) {
  const [open, setOpen] = useState(false)
  const start = useRef<{ x: number; y: number } | null>(null)
  const suppressClick = useRef(false)

  const begin = (event: TouchEvent) => {
    const touch = event.touches[0]
    start.current = { x: touch.clientX, y: touch.clientY }
    suppressClick.current = false
  }
  const finish = (event: TouchEvent) => {
    const origin = start.current
    start.current = null
    if (!origin || disabled) return
    const touch = event.changedTouches[0]
    const dx = touch.clientX - origin.x
    const dy = touch.clientY - origin.y
    if (Math.abs(dx) < 44 || Math.abs(dx) <= Math.abs(dy) * 1.2) return
    suppressClick.current = true
    setOpen(dx < 0)
  }

  return <div className="relative overflow-hidden rounded-lg bg-red-700">
    <button type="button" aria-label={accessibleLabel} aria-expanded={open} disabled={disabled} onFocus={() => setOpen(true)} onClick={() => { onAction(); setOpen(false) }} className="absolute inset-y-0 right-0 grid w-20 place-items-center bg-red-700 text-sm font-extrabold text-white disabled:opacity-50">
      {actionLabel}
    </button>
    <div
      onTouchStart={begin}
      onTouchEnd={finish}
      onClickCapture={(event) => {
        if (!suppressClick.current) return
        event.preventDefault()
        event.stopPropagation()
        suppressClick.current = false
      }}
      className={`relative touch-pan-y transition-transform duration-200 ease-out ${open ? '-translate-x-20' : 'translate-x-0'}`}
    >
      {children}
    </div>
  </div>
}
