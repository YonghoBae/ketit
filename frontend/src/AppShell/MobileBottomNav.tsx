import type { ReactNode } from 'react'
import { Link, useLocation } from 'react-router'
import { BoltIcon, FlameIcon, HomeIcon, UserIcon } from './icons'
import { isNavActive } from './navActive'

/**
 * 하단 탭 다섯 개. 가운데는 **챗봇**이다(화면 위계는 `frontend/CLAUDE.md`가 정본).
 *
 * <p>구조와 치수는 **daisyUI 5의 `dock`**이 준다 — 고정 위치, `safe-area-inset-bottom`을
 * 더한 높이, 항목 균등 분배, 활성 항목 아래 밑줄까지 컴포넌트 CSS에 들어 있다. 직접 짤 때는
 * 이 값들을 손으로 맞춰야 했고, 실제로 아이콘 광학 크기가 어긋난 채로 들어간 적이 있다.
 * daisyUI는 CSS만 쓰므로(JS 없음) 라우팅과 활성 판정은 그대로 우리 것이다.
 *
 * <p>색은 우리 토큰이다. `index.css`에서 daisyUI 테마 변수에 우리 색을 연결해 두었고
 * 기본 테마는 끄고 `dock` 하나만 켰다 — 전체를 켜면 쓰지 않는 CSS가 78kB 들어온다.
 *
 * <p>가운데에 상시 강조(검정 알약·띄운 원형)를 두지 않는다. 탭바의 일은 "지금 어디인지"를
 * 알리는 것이고, 상시 강조는 활성 표시와 경쟁한다. Flowbite·Material이 쓰는 띄운 원형은
 * 라벨을 붙일 수 없어 화면 이동용 탭에 맞지 않는다.
 */
const tabs: { to: string; label: string; mark: () => ReactNode }[] = [
  { to: '/', label: '티켓', mark: () => <HomeIcon /> },
  { to: '/lastcall', label: '라스트콜', mark: () => <FlameIcon /> },
  // 가운데는 브랜드 마크다. 자동구매에 붙어 있을 때는 아무 뜻이 없었다. 글자는 baseline
  // 기준이라 아이콘과 광학 중심이 다르므로 SVG와 같은 21px에 `leading-none`을 준다.
  { to: '/search/chat', label: '챗봇', mark: () => (
    <span aria-hidden="true" className="text-[21px] font-black leading-none">K</span>
  ) },
  { to: '/agents', label: '자동구매', mark: () => <BoltIcon /> },
  { to: '/my', label: '마이', mark: () => <UserIcon /> },
]

export default function MobileBottomNav() {
  const { pathname } = useLocation()

  return (
    <nav aria-label="주요 화면" className="dock border-t border-line bg-surface/95 backdrop-blur-lg md:hidden">
      {tabs.map((tab) => {
        const active = isNavActive(tab.to, pathname)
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
