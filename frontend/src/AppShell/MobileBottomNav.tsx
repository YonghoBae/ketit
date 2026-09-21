import type { ReactNode } from 'react'
import { Link, useLocation } from 'react-router'
import { BoltIcon, HomeIcon, MessageIcon, PlusIcon, UserIcon } from './icons'
import { isNavActive } from './navActive'

/**
 * 탭 루트는 뒤로 버튼을 두지 않는다 — 목적지이지 단계가 아니다. `AppShell`의
 * `chromeByRoute`가 그 예외를 이 목록과 맞춰야 하며, `chromeByRoute.test.tsx`가
 * 둘이 갈라지지 않게 잡는다.
 */
export const tabs: { to: string; label: string; mark: () => ReactNode }[] = [
  { to: '/', label: '홈', mark: () => <HomeIcon /> },
  { to: '/agents', label: '자동구매', mark: () => <BoltIcon /> },
  { to: '/sell', label: '판매', mark: () => <PlusIcon /> },
  { to: '/chat', label: '채팅', mark: () => <MessageIcon /> },
  { to: '/my', label: '마이페이지', mark: () => <UserIcon /> },
]

/**
 * 하단 탭 다섯 개. 가장 중요한 생성 행동인 **판매**를 가운데에 둔다.
 *
 * <p>구조와 치수는 **daisyUI 5의 `dock`**이 준다 — 고정 위치, `safe-area-inset-bottom`을
 * 더한 높이, 항목 균등 분배, 활성 항목 아래 밑줄까지 컴포넌트 CSS에 들어 있다. 직접 짤 때는
 * 이 값들을 손으로 맞춰야 했고, 실제로 아이콘 광학 크기가 어긋난 채로 들어간 적이 있다.
 * daisyUI는 CSS만 쓰므로(JS 없음) 라우팅과 활성 판정은 그대로 우리 것이다.
 *
 * <p>색은 우리 토큰이다. `index.css`에서 daisyUI 테마 변수에 우리 색을 연결해 두었고
 * 기본 테마는 끄고 `dock` 하나만 켰다 — 전체를 켜면 쓰지 않는 CSS가 78kB 들어온다.
 *
 * <p>판매도 다른 탭과 같은 높이·활성 규칙을 써서 하단바의 현재 위치 표시를 흐리지 않는다.
 * 가운데 배치 자체로 우선순위를 만들고, 활성 상태에서만 브랜드 색과 밑줄을 사용한다.
 */
export default function MobileBottomNav() {
  const { pathname } = useLocation()

  return (
    <nav aria-label="주요 화면" className="dock z-40 border-t border-line bg-surface/95 backdrop-blur-lg md:hidden">
      {tabs.map((tab) => {
        // 모바일에는 별도 라스트콜 탭이 없으므로 라스트콜 화면도 홈 묶음으로 표시한다.
        const active = isNavActive(tab.to, pathname) || (tab.to === '/' && pathname === '/lastcall')
        return (
          <Link
            key={tab.to}
            to={tab.to}
            aria-current={active ? 'page' : undefined}
            className={active ? 'dock-active text-brand-green' : 'text-ink-secondary'}
          >
            {tab.mark()}
            <span className={`dock-label ${active ? 'font-extrabold' : 'font-bold'}`}>{tab.label}</span>
          </Link>
        )
      })}
    </nav>
  )
}
