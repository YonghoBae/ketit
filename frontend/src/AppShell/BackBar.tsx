import type { ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { ChevronLeftIcon } from './icons'

export type BackBarAction = {
  /** 아이콘 액션. 텍스트 액션(`text`)이면 비운다. */
  icon?: ReactNode
  /** 원본 `.mini-link` 같은 텍스트 액션 */
  text?: string
  /** 버튼의 접근 가능한 이름 */
  label: string
  /** 링크 액션의 목적지. 없으면 버튼 액션이고 `onClick`이 동작을 준다. */
  to?: string
  /** 상태를 바꾸는 액션. 라우트 맵이 아니라 페이지가 `useBackBarAction`으로 실어 보낸다. */
  onClick?: () => void
  /** 토글 액션의 눌림 상태 (관심 티켓 `편집`). */
  pressed?: boolean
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

  return (
    <header
      aria-label="화면 헤더"
      className={`sticky top-0 z-20 grid h-13 items-center border-b border-line-subtle bg-surface md:hidden ${
        back ? 'grid-cols-[44px_1fr_auto] px-2' : 'grid-cols-[1fr_auto] px-5'
      }`}
    >
      {back && (
        <button type="button" aria-label="뒤로" className={iconButton} onClick={() => navigate(-1)}>
          <ChevronLeftIcon />
        </button>
      )}
      {/* back bar는 가운데 15px/800, title bar(탭 목적지)는 좌측 20px/900 — 원본 `.header-title`. */}
      <strong
        className={
          back
            ? 'text-center text-[15px] font-extrabold tracking-[-0.02em] text-ink'
            : 'text-[20px] font-black tracking-[-0.05em] text-ink'
        }
      >
        {title}
      </strong>
      {action ? (
        action.to ? (
          <Link
            to={action.to}
            aria-label={action.label}
            className={action.icon ? iconButton : textButton}
          >
            {action.icon ?? action.text}
          </Link>
        ) : (
          <button
            type="button"
            onClick={action.onClick}
            aria-label={action.label}
            aria-pressed={action.pressed}
            className={action.icon ? iconButton : textButton}
          >
            {action.icon ?? action.text}
          </button>
        )
      ) : (
        back && <span className="w-11" />
      )}
    </header>
  )
}
