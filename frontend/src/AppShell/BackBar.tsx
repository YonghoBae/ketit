import type { ReactNode } from 'react'
import { Link } from 'react-router'
import BackButton from './BackButton'
import { notificationLabel } from './notificationBellLabel'
import { useUnreadNotifications } from '../features/notifications/unreadNotificationsContext'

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
const textButton = 'flex h-11 items-center px-2 text-xs font-extrabold text-brand-green active:bg-soft'

/**
 * 백바. 모바일은 원본 `.backbar` (getit-before.html 921–940): 52px 고정, 좌/우 아이콘 +
 * 가운데 제목. 아이콘 자리는 접근성 기준에 맞춰 42px → 44px. 데스크톱은 같은 노드가
 * 본문 폭의 페이지 제목 행이 된다 — 예전엔 `md:hidden`이라 제목·우측 액션(`+ 등록`)이
 * 데스크톱에서 통째로 사라졌다. 페이지의 h1은 `sr-only`로 두고 눈에 보이는 제목은 여기 하나다.
 *
 * `back={false}`면 뒤로 버튼 자리를 비워 원본 `.header` (탭 화면의 타이틀 바)가
 * 된다. 그리드·높이·제목·우측 액션이 모두 같아서 별도 컴포넌트를 만들 이유가 없다.
 */
export default function BackBar({
  title,
  action,
  back = true,
  parent,
  width = 'max-w-[1200px]',
}: {
  title: string
  action?: BackBarAction
  back?: boolean
  /** 뒤로가 가는 상위 화면. `BackButton`의 `parent`다. 없으면 히스토리 뒤로다. */
  parent?: string
  /** 데스크톱에서 본문과 같은 폭 클래스. AppShell이 넘긴다. */
  width?: string
}) {
  const { unreadCount } = useUnreadNotifications()
  const actionLabel = action?.to === '/notifications' ? notificationLabel(unreadCount) : action?.label
  return (
    <header
      aria-label="화면 헤더"
      className={`sticky top-0 z-20 grid min-h-13 grid-cols-[1fr_minmax(0,auto)_1fr] items-center border-b border-line-subtle bg-surface px-2 md:static md:mx-auto md:h-auto md:w-full ${width} md:grid-cols-[auto_1fr_auto] md:gap-2 md:border-0 md:bg-transparent md:px-6 md:pt-8`}
    >
      {back ? (
        <BackButton className="justify-self-start" parent={parent} />
      ) : (
        <span />
      )}
      <strong className="text-center text-[15px] font-extrabold tracking-[-0.02em] text-ink md:text-left md:text-2xl md:tracking-[-0.03em]">
        {title}
      </strong>
      {action ? (
        <Link
          to={action.to}
          aria-label={actionLabel}
          className={`${action.icon ? iconButton : textButton} justify-self-end`}
        >
          {action.icon ?? action.text}
        </Link>
      ) : (
        <span className="w-11" />
      )}
    </header>
  )
}
