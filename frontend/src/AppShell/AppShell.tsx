import { useState } from 'react'
import { Outlet, matchPath, useLocation } from 'react-router'
import BackBar from './BackBar'
import type { BackBarAction } from './BackBar'
import { BackBarTitleContext } from './backBarTitle'
import DesktopHeader from './DesktopHeader'
import MobileBottomNav from './MobileBottomNav'
import MobileHeader from './MobileHeader'
import { BellIcon, MessageIcon } from './icons'

export type Chrome = {
  /** 있으면 모바일 상단이 글로벌 헤더 대신 백바가 된다. */
  backBar?: { title: string; action?: BackBarAction; back?: boolean }
  bottomNav: boolean
  /** 모바일에서 `main`이 비워둘 하단 여백 (고정 하단 요소 높이만큼). */
  padBottom: string
}

const defaultChrome: Chrome = { bottomNav: true, padBottom: 'pb-24' }

/**
 * 라우트 → 크롬 매핑. 화면별 규칙은 여기 한 곳에만 둔다.
 * 페이지 컴포넌트는 자기 크롬을 알지 못한다.
 */
const chromeByRoute: { path: string; chrome: Chrome }[] = [
  {
    path: '/tickets/:ticketId',
    // 하단 탭 대신 화면 자체의 고정 액션바가 자리를 쓴다.
    chrome: { backBar: { title: '티켓 상세' }, bottomNav: false, padBottom: 'pb-28' },
  },
  {
    // 원본 agent-home (4100)은 글로벌 헤더가 아니라 `예약 구매` 타이틀 바다.
    path: '/agents',
    chrome: {
      backBar: {
        title: '예약 구매',
        back: false,
        action: { icon: <BellIcon />, label: '알림', to: '/notifications' },
      },
      bottomNav: true,
      padBottom: 'pb-24',
    },
  },
  {
    path: '/agents/new',
    chrome: { backBar: { title: '예약구매 조건 설정' }, bottomNav: false, padBottom: 'pb-8' },
  },
  {
    path: '/trade/:orderId',
    chrome: {
      backBar: {
        title: '거래 진행',
        action: { icon: <MessageIcon />, label: '판매자와 채팅', to: '/chat' },
      },
      bottomNav: true,
      padBottom: 'pb-24',
    },
  },
]

function chromeFor(pathname: string): Chrome {
  return chromeByRoute.find((r) => matchPath(r.path, pathname))?.chrome ?? defaultChrome
}

export default function AppShell() {
  const chrome = chromeFor(useLocation().pathname)
  // 페이지가 단계에 따라 제목을 덮어쓸 수 있다 (`useBackBarTitle`).
  const [override, setOverride] = useState<string | null>(null)

  return (
    <div className="min-h-screen bg-page">
      <DesktopHeader />
      {chrome.backBar ? (
        <BackBar
          title={override ?? chrome.backBar.title}
          action={chrome.backBar.action}
          back={chrome.backBar.back}
        />
      ) : (
        <MobileHeader />
      )}
      <main
        className={`mx-auto max-w-[1200px] px-4 pt-4 md:px-6 md:pb-12 md:pt-8 ${chrome.padBottom}`}
      >
        <BackBarTitleContext.Provider value={setOverride}>
          <Outlet />
        </BackBarTitleContext.Provider>
      </main>
      {chrome.bottomNav && <MobileBottomNav />}
    </div>
  )
}
