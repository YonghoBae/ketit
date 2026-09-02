import { useState, type ReactNode } from 'react'

/**
 * 원본 `.chat-compose`. 모바일에서는 하단 고정(라우트 크롬이 `pb-28`을 비워둔다),
 * 데스크톱에서는 본문 끝에 그대로 놓인다.
 *
 * 입력은 로컬/세션 상태에 append 만 한다 — 상대 응답을 만들지 않는다.
 */
export default function ChatComposer({
  label,
  placeholder,
  onSend,
  children,
}: {
  /** 입력창의 접근성 이름 */
  label: string
  placeholder: string
  onSend: (text: string) => void
  /** 입력줄 위에 붙는 CTA (원본 `.chat-continue`) */
  children?: ReactNode
}) {
  const [text, setText] = useState('')

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (!text.trim()) return
        onSend(text)
        setText('')
      }}
      className="fixed inset-x-0 bottom-0 z-30 mx-auto flex max-w-[1200px] flex-col gap-2 border-t border-line bg-surface px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 md:static md:mt-2 md:rounded-md md:border md:bg-surface md:py-3"
    >
      {children}
      <div className="flex gap-2">
        <input
          type="text"
          aria-label={label}
          placeholder={placeholder}
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="h-12 min-w-0 flex-1 rounded-md border border-line bg-surface px-3.5 text-sm text-ink placeholder:text-ink-secondary focus:border-green"
        />
        <button
          type="submit"
          className="h-12 shrink-0 rounded-md bg-ink px-5 text-sm font-bold text-surface"
        >
          전송
        </button>
      </div>
    </form>
  )
}
