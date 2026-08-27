import { NavLink } from 'react-router'
import { BellIcon, PlusIcon, SearchIcon } from './icons'

const iconButton =
  'grid size-11 place-items-center rounded-full text-ink active:bg-soft'

export default function MobileHeader() {
  return (
    <header
      aria-label="모바일 헤더"
      className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-line-subtle bg-surface/95 px-5 backdrop-blur-md md:hidden"
    >
      <NavLink to="/" className="text-xl font-black tracking-[-0.05em] text-ink">
        GETIT
      </NavLink>
      <div className="flex items-center gap-1">
        <NavLink
          to="/sell"
          className="flex items-center gap-1.5 rounded-pill bg-ink px-3 py-2 text-[11px] font-extrabold text-surface shadow-sm"
        >
          <PlusIcon className="size-3 stroke-[2.5]" />
          판매
        </NavLink>
        <NavLink to="/search" aria-label="검색" className={iconButton}>
          <SearchIcon />
        </NavLink>
        <NavLink to="/notifications" aria-label="알림" className={iconButton}>
          <BellIcon />
        </NavLink>
      </div>
    </header>
  )
}
