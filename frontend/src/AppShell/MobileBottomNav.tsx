import type { ReactNode } from 'react'
import { Link, useLocation } from 'react-router'
import { HomeIcon, MessageIcon, SearchIcon, UserIcon } from './icons'

/**
 * 활성 탭 판정은 원본 `updateNavActive` (getit-before.html 5943) 매핑 그대로다.
 * 홈은 `/` **정확히 일치**할 때만 — 접두사로 보면 모든 경로가 홈이 된다.
 * `/trade/*`는 계정 화면 묶음이라 MY다.
 */
const tabs: {
  to: string
  label: string
  isActive: (pathname: string) => boolean
  mark: (active: boolean) => ReactNode
}[] = [
  {
    to: '/',
    label: '홈',
    isActive: (p) => p === '/',
    mark: () => <HomeIcon />,
  },
  { to: '/search', label: '검색', isActive: (p) => p.startsWith('/search'), mark: () => <SearchIcon /> },
  {
    to: '/agents',
    label: '예약구매',
    isActive: (p) => p.startsWith('/agents'),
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
  { to: '/chat', label: '채팅', isActive: (p) => p.startsWith('/chat'), mark: () => <MessageIcon /> },
  {
    to: '/my',
    label: 'MY',
    isActive: (p) => p.startsWith('/my') || p.startsWith('/trade'),
    mark: () => <UserIcon />,
  },
]

export default function MobileBottomNav() {
  const { pathname } = useLocation()

  return (
    <nav
      aria-label="주요 화면"
      className="fixed inset-x-0 bottom-0 z-30 grid h-[72px] grid-cols-5 border-t border-line bg-surface/95 px-1 pb-3.5 pt-1.5 backdrop-blur-lg md:hidden"
    >
      {tabs.map((tab) => {
        const active = tab.isActive(pathname)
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
