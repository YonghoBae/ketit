import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'

/** 하단 네비게이션 위에서 현재 화면의 맥락을 유지한 채 AI 검색을 여는 모바일 전용 버튼. */
export default function AiChatbotFab() {
  const { pathname } = useLocation()
  const [editing, setEditing] = useState(false)
  const onAgentList = pathname === '/agents'

  useEffect(() => {
    const isEditor = (target: EventTarget | null) =>
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement ||
      (target instanceof HTMLElement && target.isContentEditable)
    const onFocusIn = (event: FocusEvent) => setEditing(isEditor(event.target))
    const onFocusOut = () => setEditing(false)
    document.addEventListener('focusin', onFocusIn)
    document.addEventListener('focusout', onFocusOut)
    return () => {
      document.removeEventListener('focusin', onFocusIn)
      document.removeEventListener('focusout', onFocusOut)
    }
  }, [])

  if (editing) return null

  return <div className={`fixed bottom-[calc(5rem+env(safe-area-inset-bottom)+1rem)] z-30 flex items-center md:hidden ${onAgentList ? 'inset-x-4 justify-between' : 'right-4'}`}>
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
    {onAgentList && <Link
      to="/agents/new"
      aria-label="자동구매 등록"
      className="inline-flex min-h-14 items-center justify-center rounded-full border-2 border-brand-green bg-brand-green px-5 text-sm font-extrabold text-white shadow-[0_8px_24px_rgb(15_35_24/0.18)] transition-transform duration-150 active:scale-95"
    >
      + 자동구매
    </Link>}
  </div>
}
