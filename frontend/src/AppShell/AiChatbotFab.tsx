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
      className="grid size-14 place-items-center rounded-full border-2 border-brand-green bg-white text-sm font-black tracking-[-0.03em] text-brand-green shadow-[0_8px_24px_rgb(15_35_24/0.16)] transition-transform duration-150 active:scale-95"
    >
      <span aria-hidden="true">AI</span>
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
