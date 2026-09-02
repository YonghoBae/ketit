import type { ReactNode } from 'react'
import { Link, useLocation } from 'react-router'
import { HomeIcon, PlusIcon, UserIcon } from './icons'
import { isNavActive } from './navActive'

const tabs: { to: string; label: string; mark: () => ReactNode }[] = [
  { to: '/', label: '티켓', mark: () => <HomeIcon /> },
  { to: '/lastcall', label: '라스트콜', mark: () => <span aria-hidden="true" className="text-lg">▦</span> },
  { to: '/sell', label: '판매', mark: () => <PlusIcon /> },
  { to: '/agents', label: '자동구매', mark: () => <span aria-hidden="true" className="text-xl font-black">K</span> },
  { to: '/my', label: '마이', mark: () => <UserIcon /> },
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
              active ? 'font-extrabold text-green-deep' : 'font-bold text-ink-secondary'
            }`}
          >
            <span className={`grid h-7 w-8 place-items-center rounded-sm ${tab.to === '/sell' ? 'bg-ink text-white' : active ? 'bg-green-soft text-green-deep' : ''}`}>{tab.mark()}</span>
            {tab.label}
          </Link>
        )
      })}
    </nav>
  )
}
