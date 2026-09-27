import { useRef, useState, type ReactNode, type TouchEvent } from 'react'

type Props = {
  actionLabel: string
  accessibleLabel: string
  disabled?: boolean
  onAction: () => void
  children: ReactNode
  /** 뒤에 숨은 액션 버튼을 잘라낼 모서리. 카드 목록은 기본값, 구분선 목록은 `rounded-none`. */
  rounded?: string
  actionClassName?: string
}

export default function SwipeActionRow({ actionLabel, accessibleLabel, disabled = false, onAction, children, rounded = 'rounded-lg', actionClassName = 'bg-red-700 text-white' }: Props) {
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

  return <div className={`relative overflow-hidden ${rounded}`}>
    {/* 버튼을 카드 아래에 깔면 1px 어긋남이 행 가장자리에 붉은 실선으로 남는다.
        옆에 두고 줄 전체를 미는 편이 겹침 자체를 없앤다. */}
    <div
      onTouchStart={begin}
      onTouchEnd={finish}
      className={`flex w-full touch-pan-y transition-transform duration-200 ease-out ${open ? '-translate-x-20' : 'translate-x-0'}`}
    >
      {/* 스와이프로 연 직후의 클릭만 삼킨다. 액션 버튼까지 막으면 열자마자 누를 수 없다. */}
      <div
        className="w-full shrink-0"
        onClickCapture={(event) => {
          if (!suppressClick.current) return
          event.preventDefault()
          event.stopPropagation()
          suppressClick.current = false
        }}
      >{children}</div>
      <button type="button" aria-label={accessibleLabel} aria-expanded={open} disabled={disabled} onFocus={() => setOpen(true)} onClick={() => { onAction(); setOpen(false) }} className={`w-20 shrink-0 text-sm font-extrabold disabled:opacity-50 ${actionClassName}`}>
        {actionLabel}
      </button>
    </div>
  </div>
}
