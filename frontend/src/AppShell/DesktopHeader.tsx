import { Link, useLocation } from 'react-router'
import { BellIcon, PlusIcon, UserIcon } from './icons'
import { isNavActive } from './navActive'

const links = [
  { to: '/', label: '마켓' },
  { to: '/search', label: '검색' },
  { to: '/agents', label: '예약구매' },
  { to: '/chat', label: '채팅' },
]

const iconButton = 'grid size-10 place-items-center rounded-full text-ink hover:bg-soft'

export default function DesktopHeader() {
  const { pathname } = useLocation()

  return (
    <header aria-label="데스크톱 헤더" className="hidden border-b border-line bg-surface md:block">
      <div className="mx-auto flex h-16 max-w-[1200px] items-center gap-8 px-6">
        <Link to="/" className="text-xl font-bold tracking-tight text-ink">
          GETIT
        </Link>
        <nav aria-label="주요 메뉴" className="flex items-center gap-6">
          {links.map((link) => {
            const active = isNavActive(link.to, pathname)
            return (
              <Link
                key={link.to}
                to={link.to}
                aria-current={active ? 'page' : undefined}
                className={`text-sm font-semibold ${active ? 'text-green-deep' : 'text-ink-secondary'}`}
              >
                {link.label}
              </Link>
            )
          })}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <Link
            to="/sell"
            className="flex items-center gap-1.5 rounded-pill bg-ink px-3.5 py-2 text-xs font-extrabold text-surface shadow-sm"
          >
            <PlusIcon className="size-3 stroke-[2.5]" />
            판매
          </Link>
          <Link to="/notifications" aria-label="알림" className={iconButton}>
            <BellIcon />
          </Link>
          <Link
            to="/my"
            aria-current={isNavActive('/my', pathname) ? 'page' : undefined}
            className={`flex items-center gap-1.5 rounded-pill px-3 py-2 text-xs font-semibold ${
              isNavActive('/my', pathname) ? 'text-green-deep' : 'text-ink-secondary'
            }`}
          >
            <UserIcon className="size-4" />
            MY
          </Link>
        </div>
      </div>
    </header>
  )
}
