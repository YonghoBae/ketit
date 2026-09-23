import { NavLink } from 'react-router'
import { CalendarIcon, SearchIcon } from './icons'
import Brand from './Brand'
import NotificationBell from './NotificationBell'
import { notificationLabel } from './notificationBellLabel'
import { useUnreadNotifications } from '../features/notifications/unreadNotificationsContext'

const iconButton =
  'grid size-11 shrink-0 place-items-center rounded-full text-ink transition-colors active:bg-soft'

export default function MobileHeader() {
  const { unreadCount } = useUnreadNotifications()
  return (
    <header
      aria-label="모바일 헤더"
      className="sticky top-0 z-20 grid gap-2 border-b border-line-subtle bg-surface/95 px-4 pb-3 pt-2 backdrop-blur-md md:hidden"
    >
      <div className="flex min-h-11 items-center justify-between gap-2"><Brand />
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
      <NavLink to="/search" aria-label="검색" className="flex min-h-11 items-center gap-2 rounded-md border border-line bg-soft px-3 text-sm text-ink-secondary">
        <SearchIcon className="size-4" />
        <span>공연명, 아티스트 검색</span>
      </NavLink>
    </header>
  )
}
