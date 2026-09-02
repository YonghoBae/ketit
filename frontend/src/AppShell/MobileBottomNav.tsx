import type { ReactNode } from 'react'
import { Link, useLocation } from 'react-router'
import { HomeIcon, MessageIcon, SearchIcon, UserIcon } from './icons'
import { isNavActive } from './navActive'

const tabs: {
  to: string
  label: string
  mark: (active: boolean) => ReactNode
}[] = [
  {
    to: '/',
    label: '홈',
    mark: () => <HomeIcon />,
  },
  { to: '/search', label: '검색', mark: () => <SearchIcon /> },
  {
    to: '/agents',
    label: '예약구매',
    mark: (active) => (
      <span
        aria-hidden="true"
        className={`text-[20px] font-black leading-[19px] tracking-[-0.08em] ${
          active ? 'text-ink' : 'text-green'
        }`}
      >
        G
      </span>
    ),
  },
  { to: '/chat', label: '채팅', mark: () => <MessageIcon /> },
  {
    to: '/my',
    label: 'MY',
    mark: () => <UserIcon />,
  },
]

export default function MobileBottomNav() {
  const { pathname } = useLocation()

  return (
    <nav
      aria-label="주요 화면"
      className="fixed inset-x-0 bottom-0 z-30 grid min-h-[72px] grid-cols-5 border-t border-line bg-surface/95 px-1 pb-[max(0.875rem,env(safe-area-inset-bottom))] pt-1.5 backdrop-blur-lg md:hidden"
    >
      {tabs.map((tab) => {
        const active = isNavActive(tab.to, pathname)
        return (
          <Link
            key={tab.to}
            to={tab.to}
            aria-current={active ? 'page' : undefined}
            className={`flex min-h-11 flex-col items-center justify-center gap-[3px] text-[11px] ${
              active ? 'font-extrabold text-ink' : 'font-bold text-ink-secondary'
            }`}
          >
            {tab.mark(active)}
            {tab.label}
          </Link>
        )
      })}
    </nav>
  )
}
