import type { ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { ChevronLeftIcon } from './icons'

export type BackBarAction = {
  icon: ReactNode
  /** 버튼의 접근 가능한 이름 */
  label: string
  to: string
}

const iconButton = 'grid size-11 place-items-center rounded-full text-ink active:bg-soft'

/**
 * 모바일 전용 백바. 원본 `.backbar` (getit-before.html 921–940): 52px 높이,
 * 좌/우 아이콘 + 가운데 제목. 아이콘 자리는 접근성 기준에 맞춰 42px → 44px.
 */
export default function BackBar({ title, action }: { title: string; action?: BackBarAction }) {
  const navigate = useNavigate()

  return (
    <header
      aria-label="화면 헤더"
      className="sticky top-0 z-20 grid h-13 grid-cols-[44px_1fr_44px] items-center border-b border-line-subtle bg-surface px-2 md:hidden"
    >
      <button type="button" aria-label="뒤로" className={iconButton} onClick={() => navigate(-1)}>
        <ChevronLeftIcon />
      </button>
      <strong className="text-center text-[15px] font-extrabold tracking-[-0.02em] text-ink">
        {title}
      </strong>
      {action ? (
        <Link to={action.to} aria-label={action.label} className={iconButton}>
          {action.icon}
        </Link>
      ) : (
        <span />
      )}
    </header>
  )
}
