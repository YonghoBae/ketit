import type { ReactNode } from 'react'
import { Link, useLocation } from 'react-router'
import { HomeIcon, MessageIcon, UserIcon } from './icons'
import { isNavActive } from './navActive'

/**
 * 하단 탭 다섯 개. 가운데는 **챗봇**이다.
 *
 * <p>챗봇이 이 제품의 주 기능이므로 가장 누르기 쉬운 자리를 가져간다. 검색은 조건을 아는
 * 사람이 쓰는 화면이라 헤더 돋보기로 들어가고, 판매는 모바일 헤더의 알약 버튼이다 —
 * 둘 다 진입점이 이미 있다.
 */
const tabs: { to: string; label: string; mark: () => ReactNode }[] = [
  { to: '/', label: '티켓', mark: () => <HomeIcon /> },
  { to: '/lastcall', label: '라스트콜', mark: () => <span aria-hidden="true" className="text-lg">▦</span> },
  { to: '/search/chat', label: '챗봇', mark: () => <MessageIcon /> },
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
            <span className={`grid h-7 w-8 place-items-center rounded-sm ${
              tab.to === '/search/chat' ? 'bg-ink text-white' : active ? 'bg-green-soft text-green-deep' : ''}`}>{tab.mark()}</span>
            {tab.label}
          </Link>
        )
      })}
    </nav>
  )
}
