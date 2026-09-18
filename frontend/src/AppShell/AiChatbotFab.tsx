import { useEffect, useState } from 'react'
import { Link } from 'react-router'

/** 하단 네비게이션 위에서 현재 화면의 맥락을 유지한 채 AI 검색을 여는 모바일 전용 버튼. */
export default function AiChatbotFab() {
  const [editing, setEditing] = useState(false)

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

  return (
    <Link
      to="/search/chat"
      aria-label="AI 티켓 챗봇 열기"
      className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom)+1rem)] right-4 z-30 grid size-14 place-items-center rounded-full border border-white/30 bg-brand-green-strong text-sm font-black tracking-[-0.03em] text-white shadow-[0_8px_24px_rgb(15_35_24/0.24)] transition-transform duration-150 active:scale-95 md:hidden"
    >
      <span aria-hidden="true">AI</span>
    </Link>
  )
}
