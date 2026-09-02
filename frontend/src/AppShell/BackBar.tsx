import type { ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { ChevronLeftIcon } from './icons'

export type BackBarAction = {
  /** 아이콘 액션. 텍스트 액션(`text`)이면 비운다. */
  icon?: ReactNode
  /** 원본 `.mini-link` 같은 텍스트 액션 */
  text?: string
  /** 버튼의 접근 가능한 이름 */
  label: string
  to: string
}

const iconButton = 'grid size-11 place-items-center rounded-full text-ink active:bg-soft'
const textButton = 'flex h-11 items-center px-2 text-xs font-extrabold text-green-deep active:bg-soft'

/**
 * 모바일 전용 백바. 원본 `.backbar` (getit-before.html 921–940): 52px 높이,
 * 좌/우 아이콘 + 가운데 제목. 아이콘 자리는 접근성 기준에 맞춰 42px → 44px.
 *
 * `back={false}`면 뒤로 버튼 자리를 비워 원본 `.header` (탭 화면의 타이틀 바)가
 * 된다. 그리드·높이·제목·우측 액션이 모두 같아서 별도 컴포넌트를 만들 이유가 없다.
 */
export default function BackBar({
  title,
  action,
  back = true,
}: {
  title: string
  action?: BackBarAction
  back?: boolean
}) {
  const navigate = useNavigate()
  const location = useLocation()

  return (
    <header
      aria-label="화면 헤더"
      className="sticky top-0 z-20 grid h-13 grid-cols-[44px_1fr_auto] items-center border-b border-line-subtle bg-surface px-2 md:hidden"
    >
      {back ? (
        <button type="button" aria-label="뒤로" className={iconButton} onClick={() => location.key === 'default' ? navigate('/', { replace: true }) : navigate(-1)}>
          <ChevronLeftIcon />
        </button>
      ) : (
        <span />
      )}
      <strong className="text-center text-[15px] font-extrabold tracking-[-0.02em] text-ink">
        {title}
      </strong>
      {action ? (
        <Link
          to={action.to}
          aria-label={action.label}
          className={action.icon ? iconButton : textButton}
        >
          {action.icon ?? action.text}
        </Link>
      ) : (
        <span className="w-11" />
      )}
    </header>
  )
}
