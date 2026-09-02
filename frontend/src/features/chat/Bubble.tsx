import type { ReactNode } from 'react'

/** 원본 `.bubble` — `bubble bot` = 상대(peer), `bubble user` = 나(me). */
export default function Bubble({
  from,
  className,
  children,
}: {
  from: 'me' | 'peer'
  className?: string
  children: ReactNode
}) {
  // DESIGN.md Shapes: 말풍선은 18px, 발신 방향 모서리만 6px로 깎는다.
  const tone =
    from === 'me'
      ? 'ml-auto rounded-tr-[6px] bg-ink text-surface shadow-[0_3px_10px_rgba(17,20,18,0.18)]'
      : 'rounded-tl-[6px] border border-line bg-surface text-ink'

  return (
    <div
      data-from={from}
      className={`max-w-[84%] rounded-[18px] px-3.5 py-3 text-sm leading-relaxed ${tone} ${className ?? ''}`}
    >
      {children}
    </div>
  )
}
