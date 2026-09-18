import { NavLink } from 'react-router'
import { BellIcon, CalendarIcon, SearchIcon } from './icons'
import Brand from './Brand'

const iconButton =
  'grid size-11 shrink-0 place-items-center rounded-full text-ink transition-colors active:bg-soft'

export default function MobileHeader() {
  return (
    <header
      aria-label="모바일 헤더"
      className="sticky top-0 z-20 flex h-14 items-center justify-between gap-1 border-b border-line-subtle bg-surface/95 px-4 backdrop-blur-md md:hidden"
    >
      <Brand />
      <nav aria-label="모바일 빠른 메뉴" className="flex shrink-0 items-center">
        <NavLink
          to="/?lastcall=1&view=calendar#lastcall"
          aria-label="라스트콜 달력"
          className={iconButton}
        >
          <CalendarIcon />
        </NavLink>
        <NavLink to="/search" aria-label="검색" className={iconButton}>
          <SearchIcon />
        </NavLink>
        <NavLink to="/notifications" aria-label="알림" className={iconButton}>
          <BellIcon />
        </NavLink>
        <NavLink to="/search/chat" aria-label="AI 챗봇" className={iconButton}>
          <span aria-hidden="true" className="text-[21px] font-black leading-none">K</span>
        </NavLink>
      </nav>
    </header>
  )
}
