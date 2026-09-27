import { Link, useLocation } from 'react-router'
import { isMobileTabActive } from './navActive'
import { useUnreadChats } from '../features/chat/unreadChatsContext'
import { tabs } from './mobileTabs'
import useTypingFocus from './useTypingFocus'

/**
 * 탭 루트는 뒤로 버튼을 두지 않는다 — 목적지이지 단계가 아니다. `AppShell`의
 * `chromeByRoute`가 그 예외를 이 목록과 맞춰야 하며, `chromeByRoute.test.tsx`가
 * 둘이 갈라지지 않게 잡는다.
 */
/**
 * 하단 탭 다섯 개. 가장 중요한 생성 행동인 **판매**를 가운데에 둔다.
 *
 * <p>고정 위치·높이·safe area를 이 컴포넌트가 직접 소유한다. daisyUI `dock`은 자식에
 * `height: 100%`와 하단 margin을 함께 주어 모바일 브라우저의 가변 viewport에서 라벨이
 * 잘리거나 마지막 탭이 밀리는 문제가 있었다. 각 탭에 `min-w-0`과 동일한 flex 폭을 주어
 * 세로 스크롤바가 나타나도 다섯 탭이 한 화면 안에 남게 한다.
 *
 * <p>판매도 다른 탭과 같은 높이·활성 규칙을 써서 하단바의 현재 위치 표시를 흐리지 않는다.
 * 가운데 배치 자체로 우선순위를 만들고, 활성 상태에서만 브랜드 색과 밑줄을 사용한다.
 *
 * <p>입력 칸에 포커스가 있는 동안은 그리지 않는다(`useTypingFocus`). 키보드가 열리면
 * `resizes-content` 뷰포트가 줄면서 탭이 키보드 바로 위로 올라와 입력 화면(`/search`·
 * `/agents/new`·`/search/chat`)의 보이는 영역을 72px 더 먹었다. 본문 `padBottom`은 그대로
 * 둔다 — 입력 중에 여백이 줄었다 늘면 스크롤 위치가 튄다.
 */
export default function MobileBottomNav() {
  const { pathname, search, hash } = useLocation()
  const { unreadCount } = useUnreadChats()
  const typing = useTypingFocus()

  if (typing) return null

  return (
    <nav aria-label="주요 화면" className="fixed inset-x-0 bottom-0 z-50 flex h-[calc(4.5rem+env(safe-area-inset-bottom))] w-full items-start justify-around border-t border-line bg-surface/95 px-2 pt-2 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg md:hidden">
      {tabs.map((tab) => {
        const active = isMobileTabActive(tab.to, pathname)
        return (
          <Link
            key={tab.to}
            to={tab.to}
            aria-label={tab.to === '/chat' && unreadCount > 0 ? `채팅, 읽지 않은 메시지 ${unreadCount}건` : tab.name}
            aria-current={active ? 'page' : undefined}
            onClick={(event) => {
              // 지금 보는 탭 루트를 다시 누르면 같은 주소를 쌓지 않고 맨 위로 올린다. 쿼리가 붙은
              // 주소(`/agents?sub=ended` 등)에서는 기존대로 탭 루트로 이동해 하위 선택을 푼다.
              if (pathname !== tab.to || search || hash) return
              event.preventDefault()
              const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
              window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' })
            }}
            className={`relative flex h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-md after:absolute after:bottom-0.5 after:h-1 after:rounded-full after:bg-current after:transition-[width] ${active ? 'text-brand-green after:w-10' : 'text-ink-secondary after:w-0'}`}
          >
            <span className="relative inline-grid">
              {tab.mark()}
              {tab.to === '/chat' && unreadCount > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute -right-3 -top-2 grid min-h-4 min-w-4 place-items-center rounded-pill border border-surface bg-red-500 px-1 text-[9px] font-extrabold leading-none text-white"
                >
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </span>
            {/* 큰 글꼴(150%)에서 옛 라벨 `마이페이지`가 칸 폭(약 79px)을 넘어 옆 탭 라벨과 겹쳤다.
                라벨을 `마이`로 줄인 뒤에도 더 큰 글꼴을 위해 칸 안에서 말줄임으로 자른다. `truncate`가 넘침을 가리므로 줄 높이를 `leading-none`
                보다 넉넉히 두어 한글 글리프 위아래가 잘리지 않게 한다. */}
            <span className={`max-w-full truncate px-0.5 text-[11px] leading-tight ${active ? 'font-extrabold' : 'font-bold'}`}>{tab.label}</span>
          </Link>
        )
      })}
    </nav>
  )
}
