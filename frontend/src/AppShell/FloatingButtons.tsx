import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import PosterImage from '../features/common/PosterImage'
import { HeartIcon } from './icons'
import type { LatestViewed } from './useLatestViewed'
import useTypingFocus from './useTypingFocus'
import { recentShortcutOrigin } from './recentShortcutReturnTo'

/** 이만큼은 움직여야 방향으로 친다. 손가락 떨림이나 관성 끝의 1~2px로 버튼이 깜빡이지 않게. */
const SCROLL_SLOP = 8

/**
 * 아래로 스크롤하는 동안 `true`. 위로 되돌리거나 맨 위 근처로 오면 `false`.
 *
 * <p>FAB는 우하단에 두 개가 쌓여 있어 목록을 내리는 동안 카드 오른쪽 끝(가격·하트·`나머지 N개 보기`)을
 * 덮는다. 내리는 중은 콘텐츠를 읽는 중이고, 올리는 것은 무언가를 찾는 신호라 그때 되돌린다.
 */
function useScrollingDown() {
  const [down, setDown] = useState(false)

  useEffect(() => {
    let last = window.scrollY
    const onScroll = () => {
      const y = window.scrollY
      if (y <= SCROLL_SLOP) {
        setDown(false)
        last = y
        return
      }
      if (Math.abs(y - last) < SCROLL_SLOP) return
      setDown(y > last)
      last = y
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return down
}

/**
 * 하단 네비게이션 위 우측의 모바일 전용 버튼 둘. 맨 아래가 **최근 본·찜 바로가기**, 그 위가
 * **AI 챗봇**이다(S15P21B105-383). 최근 본·찜 바로가기를 쇼핑 앱의 관례 자리(맨 아래)에 두고
 * 챗봇을 그 위로 올렸다.
 *
 * <p>둘은 한 컨테이너에 있어 같이 숨고 같이 접힌다. 입력 중에는 아예 그리지 않고(하단 탭과
 * 같은 `useTypingFocus`), 아래로 스크롤하는 동안은 오른쪽 밖으로 접어 둔다. 접힌 동안은
 * `inert`라 포커스·탭이 닿지 않는다. 움직임은 `motion-reduce`에서 전환 없이 바로 바뀐다.
 *
 * <p>최근 본 버튼은 가장 최근 본 공연의 포스터를 썸네일로 보인다(`useLatestViewed`). 없거나
 * 비로그인이면 하트 아이콘이다. 목적지는 찜 화면의 `최근 본` 탭이고, 비로그인이면 그 라우트의
 * `RequireAuth`가 로그인으로 보냈다가 돌려보낸다.
 *
 * <p>크기는 둘 다 48px(터치 타깃 44px 이상)이다. 56px 둘을 쌓으면 카드 오른쪽을 가리는 높이가
 * 두 배를 넘는다.
 */
export default function FloatingButtons({ latestViewed }: { latestViewed: LatestViewed | null }) {
  const editing = useTypingFocus()
  const collapsed = useScrollingDown()
  const location = useLocation()
  const returnTo = recentShortcutOrigin(location.pathname, location.search)

  if (editing) return null

  return <div
    data-collapsed={collapsed || undefined}
    inert={collapsed}
    className={`fixed bottom-[calc(5rem+env(safe-area-inset-bottom)+1rem)] right-4 z-30 flex flex-col items-center gap-3 transition-[translate,opacity] duration-200 ease-out motion-reduce:transition-none md:hidden ${collapsed ? 'pointer-events-none translate-x-[calc(100%+1rem)] opacity-0' : ''}`}
  >
    <Link
      to="/search/chat"
      aria-label="AI 티켓 챗봇 열기"
      className="grid size-12 place-items-center rounded-full border-2 border-brand-green bg-white text-brand-green shadow-[0_8px_24px_rgb(15_35_24/0.16)] transition-transform duration-150 active:scale-95"
    >
      <svg aria-hidden="true" viewBox="0 0 32 32" className="size-8" fill="none">
        <path
          d="M24 18c0 5-4.5 8.5-10 8.5a12 12 0 0 1-3.5-.5L5 29l1.5-6C4.9 21.7 4 20 4 18c0-5 4.5-8.5 10-8.5S24 13 24 18Z"
          stroke="currentColor"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="11" cy="18" r="1.3" fill="currentColor" />
        <circle cx="17" cy="18" r="1.3" fill="currentColor" />
        <path
          d="m26 3 1.1 3.9L31 8l-3.9 1.1L26 13l-1.1-3.9L21 8l3.9-1.1L26 3Z"
          fill="currentColor"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </Link>
    <Link
      to="/my/wishlist?tab=viewed"
      state={returnTo ? { returnTo } : undefined}
      aria-label="최근 본·찜한 공연 보기"
      className="grid size-12 place-items-center overflow-hidden rounded-lg border-2 border-white bg-white text-ink-secondary shadow-[0_8px_24px_rgb(15_35_24/0.16)] outline outline-1 -outline-offset-1 outline-line transition-transform duration-150 active:scale-95"
    >
      {latestViewed?.posterUrl
        ? <PosterImage src={latestViewed.posterUrl} alt="" width={48} height={48} className="size-full rounded-md bg-soft object-cover" />
        : <HeartIcon className="size-6" />}
    </Link>
  </div>
}
