import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import useTypingFocus from './useTypingFocus'

/** 이만큼은 움직여야 방향으로 친다. 손가락 떨림이나 관성 끝의 1~2px로 버튼이 깜빡이지 않게. */
const SCROLL_SLOP = 8

/**
 * 아래로 스크롤하는 동안 `true`. 위로 되돌리거나 맨 위 근처로 오면 `false`.
 *
 * <p>FAB는 우하단 56px 원이라 목록을 내리는 동안 카드 오른쪽 끝(가격·하트·`나머지 N개 보기`)을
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
 * 하단 네비게이션 위에서 현재 화면의 맥락을 유지한 채 AI 검색을 여는 모바일 전용 버튼.
 *
 * <p>입력 중에는 아예 그리지 않고(하단 탭과 같은 `useTypingFocus`), 아래로 스크롤하는 동안은
 * 오른쪽 밖으로 접어 둔다. 접힌 동안은 `inert`라 포커스·탭이 닿지 않는다. 움직임은
 * `motion-reduce`에서 전환 없이 바로 바뀐다.
 */
export default function AiChatbotFab() {
  const editing = useTypingFocus()
  const collapsed = useScrollingDown()

  if (editing) return null

  return <div
    data-collapsed={collapsed || undefined}
    inert={collapsed}
    className={`fixed bottom-[calc(5rem+env(safe-area-inset-bottom)+1rem)] right-4 z-30 flex items-center transition-[translate,opacity] duration-200 ease-out motion-reduce:transition-none md:hidden ${collapsed ? 'pointer-events-none translate-x-[calc(100%+1rem)] opacity-0' : ''}`}
  >
    <Link
      to="/search/chat"
      aria-label="AI 티켓 챗봇 열기"
      className="grid size-14 place-items-center rounded-full border-2 border-brand-green bg-white text-brand-green shadow-[0_8px_24px_rgb(15_35_24/0.16)] transition-transform duration-150 active:scale-95"
    >
      <svg aria-hidden="true" viewBox="0 0 32 32" className="size-9" fill="none">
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
  </div>
}
