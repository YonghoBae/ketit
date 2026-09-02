import { useState } from 'react'
import { Outlet, matchPath, useLocation } from 'react-router'
import BackBar from './BackBar'
import type { BackBarAction } from './BackBar'
import { BackBarActionContext, BackBarTitleContext, type BackBarHandler } from './backBarTitle'
import DesktopHeader from './DesktopHeader'
import MobileBottomNav from './MobileBottomNav'
import MobileHeader from './MobileHeader'
import { BellIcon, MessageIcon, MoreIcon, ShareIcon } from './icons'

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
    // 우측 공유는 원본에서 동작 없는 버튼이라 갈 곳을 만들어 주는 대신 `/more` 스텁으로 보낸다.
    chrome: {
      backBar: { title: '티켓 상세', action: { icon: <ShareIcon />, label: '공유', to: '/more' } },
      bottomNav: false,
      padBottom: 'pb-28',
    },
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
    // 원본 payment (3944): 백바 `안전결제`, 고정 결제 버튼이 하단을 쓴다.
    path: '/checkout/:ticketId',
    chrome: { backBar: { title: '안전결제' }, bottomNav: false, padBottom: 'pb-28' },
  },
  {
    // 원본 search (4016): 백바 + 하단 탭.
    path: '/search',
    chrome: { backBar: { title: '검색 · AI 필터' }, bottomNav: true, padBottom: 'pb-24' },
  },
  {
    // 원본 agent-chat-new (4308)
    path: '/agents/new/chat',
    chrome: { backBar: { title: '예약구매 조건 대화 설정' }, bottomNav: false, padBottom: 'pb-28' },
  },
  {
    // 원본 agent-chat (4280)
    path: '/agents/:agentId/chat',
    chrome: {
      backBar: { title: '구매 조건 정리', action: { icon: <MoreIcon />, label: '더보기', to: '/more' } },
      bottomNav: false,
      padBottom: 'pb-28',
    },
  },
  {
    // 원본 agent-match (4554)
    path: '/agents/:agentId/match',
    chrome: { backBar: { title: '예약구매 매칭 완료' }, bottomNav: false, padBottom: 'pb-8' },
  },
  {
    // 원본 chat-list (4165): 백바가 아니라 `채팅` 타이틀 바 + 하단 탭.
    path: '/chat',
    chrome: {
      backBar: {
        title: '채팅',
        back: false,
        action: { icon: <BellIcon />, label: '알림', to: '/notifications' },
      },
      bottomNav: true,
      padBottom: 'pb-24',
    },
  },
  {
    // 원본 chat-room (4212): 제목이 상대방 이름이라 페이지가 useBackBarTitle로 덮어쓴다.
    path: '/chat/:threadId',
    chrome: {
      backBar: { title: '채팅', action: { icon: <MoreIcon />, label: '더보기', to: '/more' } },
      bottomNav: false,
      padBottom: 'pb-28',
    },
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
  {
    // 원본 dispute (5146)
    path: '/trade/:orderId/dispute',
    chrome: { backBar: { title: '거래 문제 신고 (분쟁)' }, bottomNav: false, padBottom: 'pb-8' },
  },
  {
    // 원본 sell-create (4653)
    path: '/sell',
    chrome: {
      backBar: {
        title: '판매 등록',
        action: { text: '내 판매내역', label: '내 판매내역', to: '/my/sales' },
      },
      bottomNav: false,
      padBottom: 'pb-8',
    },
  },
  // `/reverse/:id`가 `/reverse/new`도 삼키므로 정적 경로가 먼저 와야 한다.
  {
    // 원본 reverse-setup (4948)
    path: '/reverse/new',
    chrome: { backBar: { title: '자동구매 설정' }, bottomNav: false, padBottom: 'pb-8' },
  },
  {
    // 원본 reverse-detail (4864). 우측 공유 버튼은 원본에서 동작이 없어 옮기지 않았다.
    path: '/reverse/listings/:id',
    chrome: { backBar: { title: '역경매 티켓' }, bottomNav: false, padBottom: 'pb-8' },
  },
  {
    // 원본 reverse-agent (5025)
    path: '/reverse/:id',
    chrome: {
      backBar: {
        title: '역경매 목표가 예약',
        action: { icon: <MoreIcon />, label: '더보기', to: '/more' },
      },
      bottomNav: false,
      padBottom: 'pb-8',
    },
  },
  {
    // 원본 seller-auction (5195): `MY` 타이틀 바 + 하단 탭.
    path: '/my',
    chrome: {
      backBar: {
        title: 'MY',
        back: false,
        action: { icon: <BellIcon />, label: '알림', to: '/notifications' },
      },
      bottomNav: true,
      padBottom: 'pb-24',
    },
  },
  {
    // 원본 profile-edit (5462): 우측 `완료`는 원본에서 뒤로 가기다 → MY 홈.
    path: '/my/profile',
    chrome: {
      backBar: { title: '프로필 관리', action: { text: '완료', label: '완료', to: '/my' } },
      bottomNav: false,
      padBottom: 'pb-8',
    },
  },
  {
    // 원본 wishlist (5804): 이 화면만 예외적으로 하단 탭이 있다. 우측 `편집`은 페이지가 핸들러를 실어 보낸다.
    path: '/my/wishlist',
    chrome: {
      backBar: { title: '관심 티켓', action: { text: '편집', label: '편집' } },
      bottomNav: true,
      padBottom: 'pb-24',
    },
  },
  {
    // 원본 recent-viewed (5354). 우측 `전체 삭제`는 원본에서 동작 없음.
    path: '/my/recent',
    chrome: {
      backBar: { title: '최근 본 티켓', action: { text: '전체 삭제', label: '전체 삭제' } },
      bottomNav: false,
      padBottom: 'pb-8',
    },
  },
  {
    // 원본 reviews-list (5421)
    path: '/my/reviews',
    chrome: { backBar: { title: '신뢰 등급 & 거래 후기' }, bottomNav: false, padBottom: 'pb-8' },
  },
  {
    // 원본 purchase-history (5691)
    path: '/my/purchases',
    chrome: { backBar: { title: '구매 내역' }, bottomNav: false, padBottom: 'pb-8' },
  },
  {
    // 원본 sales-history (5736)
    path: '/my/sales',
    chrome: {
      backBar: { title: '판매 내역', action: { text: '+ 등록', label: '+ 등록', to: '/sell' } },
      bottomNav: false,
      padBottom: 'pb-8',
    },
  },
  {
    // 원본 address-manage (5499). 우측 `+ 추가`는 원본에서 동작 없음.
    path: '/my/addresses',
    chrome: {
      backBar: { title: '주소록 관리', action: { text: '+ 추가', label: '+ 추가' } },
      bottomNav: false,
      padBottom: 'pb-8',
    },
  },
  {
    // 원본 payment-methods (5532)
    path: '/my/payments',
    chrome: { backBar: { title: '결제 수단 & 정산 계좌' }, bottomNav: false, padBottom: 'pb-8' },
  },
  {
    // 원본 notification-settings (5614)
    path: '/my/notifications',
    chrome: { backBar: { title: '알림 설정' }, bottomNav: false, padBottom: 'pb-8' },
  },
  {
    // 원본 support-center (5654)
    path: '/my/support',
    chrome: { backBar: { title: '고객센터 & 1:1 문의' }, bottomNav: false, padBottom: 'pb-8' },
  },
]

function chromeFor(pathname: string): Chrome {
  return chromeByRoute.find((r) => matchPath(r.path, pathname))?.chrome ?? defaultChrome
}

export default function AppShell() {
  const chrome = chromeFor(useLocation().pathname)
  // 페이지가 단계에 따라 제목을 덮어쓸 수 있다 (`useBackBarTitle`).
  const [override, setOverride] = useState<string | null>(null)
  // 상태를 바꾸는 백바 액션의 핸들러는 그 라우트의 페이지가 등록한다.
  const [handler, setHandler] = useState<BackBarHandler | null>(null)
  const action = chrome.backBar?.action

  return (
    <div className="min-h-screen bg-page">
      <DesktopHeader />
      {chrome.backBar ? (
        <BackBar
          title={override ?? chrome.backBar.title}
          action={action && (action.to ? action : { ...action, ...handler })}
          back={chrome.backBar.back}
        />
      ) : (
        <MobileHeader />
      )}
      <main
        className={`mx-auto max-w-[1200px] px-4 pt-4 md:px-6 md:pb-12 md:pt-8 ${chrome.padBottom}`}
      >
        <BackBarTitleContext.Provider value={setOverride}>
          <BackBarActionContext.Provider value={setHandler}>
            <Outlet />
          </BackBarActionContext.Provider>
        </BackBarTitleContext.Provider>
      </main>
      {chrome.bottomNav && <MobileBottomNav />}
    </div>
  )
}
