import { useState } from 'react'
import { SendButton } from '../../ui'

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
}: {
  /** 입력창의 접근성 이름 */
  label: string
  placeholder: string
  onSend: (text: string) => void
}) {
  const [text, setText] = useState('')

  // 고정 바는 그림자가 아니라 1px 테두리 + blur로 분리한다 (Elevation).
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (!text.trim()) return
        onSend(text)
        setText('')
      }}
      className="fixed inset-x-0 bottom-0 z-30 mx-auto flex max-w-[1200px] flex-col gap-2 border-t border-line bg-surface/95 px-4 pb-4 pt-3 backdrop-blur-md md:static md:mt-2 md:rounded-md md:border md:bg-surface md:py-3"
    >
      <div className="flex items-center gap-2">
        <input
          type="text"
          aria-label={label}
          placeholder={placeholder}
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="h-12 min-w-0 flex-1 rounded-md border border-line bg-surface px-3.5 text-sm text-ink placeholder:text-ink-secondary focus:border-green focus:outline-none"
        />
        <SendButton />
      </div>
    </form>
  )
}
