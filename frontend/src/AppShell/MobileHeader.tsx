import { NavLink } from 'react-router'
import { CalendarIcon, SearchIcon } from './icons'
import Brand from './Brand'
import NotificationBell from './NotificationBell'
import { notificationLabel } from './notificationBellLabel'
import { useUnreadNotifications } from '../features/notifications/unreadNotificationsContext'

const iconButton =
  'grid size-11 shrink-0 place-items-center rounded-full text-ink transition-colors active:bg-soft'

/**
 * 높이 500px 이하(Z플립 커버 화면 약 360×400 등)에서는 검색 줄이 스크롤과 함께 올라가고
 * 브랜드 줄(종·달력)만 붙어 있다. 헤더 전체(117px)와 하단 탭(72px)을 늘 붙여 두면 그 화면의
 * 절반이 크롬이다. 검색 줄은 맨 위로 올리면 다시 보이고, 하단 탭에서 갈 수 없는 알림·달력만
 * 늘 손에 둔다.
 *
 * 그 높이에서는 `<header>`를 `display: contents`로 풀어 두 줄을 따로 배치한다. sticky는
 * 부모 상자 안에서만 붙어 있으므로, 헤더 안에 둔 채로 브랜드 줄만 sticky로 두면 헤더가
 * 화면 밖으로 나가는 순간 같이 떠난다. DOM은 그대로라 배너 랜드마크와 그 안의 검색 링크도
 * 그대로다. 500px보다 높은 화면은 예전과 같다 — 헤더 전체가 붙어 있다.
 */
export default function MobileHeader() {
  const { unreadCount } = useUnreadNotifications()
  return (
    <header
      aria-label="모바일 헤더"
      className="sticky top-0 z-20 grid gap-2 border-b border-line-subtle bg-surface/95 px-4 pb-3 pt-2 backdrop-blur-md md:hidden max-md:[@media(max-height:500px)]:contents"
    >
      <div className="flex min-h-11 items-center justify-between gap-2 max-md:[@media(max-height:500px)]:sticky max-md:[@media(max-height:500px)]:top-0 max-md:[@media(max-height:500px)]:z-20 max-md:[@media(max-height:500px)]:bg-surface/95 max-md:[@media(max-height:500px)]:px-4 max-md:[@media(max-height:500px)]:py-2 max-md:[@media(max-height:500px)]:backdrop-blur-md"><Brand />
      <nav aria-label="모바일 빠른 메뉴" className="flex shrink-0 items-center">
        <NavLink to="/notifications" aria-label={notificationLabel(unreadCount)} className={iconButton}>
          <NotificationBell />
        </NavLink>
        <NavLink
          to="/?lastcall=1&view=calendar#lastcall"
          aria-label="임박 공연 달력"
          className={iconButton}
        >
          <CalendarIcon />
        </NavLink>
      </nav>
      </div>
      <div className="max-md:[@media(max-height:500px)]:border-b max-md:[@media(max-height:500px)]:border-line-subtle max-md:[@media(max-height:500px)]:bg-surface max-md:[@media(max-height:500px)]:px-4 max-md:[@media(max-height:500px)]:pb-3">
        <NavLink to="/search" aria-label="티켓 검색" className="flex min-h-11 items-center gap-2 rounded-md border border-line bg-soft px-3 text-sm text-ink-secondary">
          <SearchIcon className="size-4" />
          <span>공연명으로 검색</span>
        </NavLink>
      </div>
    </header>
  )
}
