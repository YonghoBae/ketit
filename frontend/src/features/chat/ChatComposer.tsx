import { useState, type ReactNode, type Ref } from 'react'
import useKeyboardInset from '../common/useKeyboardInset'
import { limitText } from '../common/textLength'

/**
 * 원본 `.chat-compose`. 모바일에서는 하단 고정(라우트 크롬이 `pb-28`을 비워둔다),
 * 데스크톱에서는 본문 끝에 그대로 놓인다.
 *
 * 입력은 로컬/세션 상태에 append 만 한다 — 상대 응답을 만들지 않는다.
 *
 * `md:w-full`은 데스크톱에서 폭이 내용만큼 줄어드는 것을 막는다. `mx-auto`의 좌우 auto
 * 마진이 flex column 부모의 stretch를 이겨 shrink-to-fit이 되면 입력창이 296px로 쪼그라든다.
 */
export default function ChatComposer({
  label,
  placeholder,
  onSend,
  children,
  className,
  inputRef,
}: {
  /** 입력창의 접근성 이름 */
  label: string
  placeholder: string
  onSend: (text: string) => void
  /** 입력줄 위에 붙는 CTA (원본 `.chat-continue`) */
  children?: ReactNode
  /** 하단 탭이 남아 있는 화면에서 위치를 올릴 때 쓴다. 겹치면 입력창이 가려진다. */
  className?: string
  /** 입력창 노드. 화면이 입력창으로 포커스를 옮길 때 쓴다(챗봇 `새 대화`). */
  inputRef?: Ref<HTMLInputElement>
}) {
  const [text, setText] = useState('')
  const keyboardInset = useKeyboardInset()

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (!text.trim()) return
        onSend(text.trim())
        setText('')
      }}
      className={`fixed inset-x-0 bottom-0 z-30 mx-auto flex max-w-[1200px] flex-col gap-2 md:w-full border-t border-line bg-surface px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 md:static md:mt-2 md:border-0 md:bg-transparent md:px-0 md:py-3 ${className ?? ''}`}
      style={{ transform: keyboardInset ? `translateY(-${keyboardInset}px)` : undefined }}
    >
      {children}
      <div className="flex items-center gap-2">
        <input
          ref={inputRef}
          type="text"
          aria-label={label}
          placeholder={placeholder}
          value={text}
          maxLength={200}
          enterKeyHint="send"
          onChange={(e) => setText(limitText(e.target.value, 200))}
          className="h-12 min-w-0 flex-1 rounded-md border border-line bg-surface px-4 text-sm text-ink shadow-sm placeholder:text-ink-secondary focus-visible:outline-brand-green!"
        />
        <button
          type="submit"
          aria-label="전송"
          // 탭해도 포커스가 입력창에 남아 키보드가 닫히지 않는다. 보낸 뒤 버튼이 disabled가 되면
          // 포커스가 body로 빠지기 때문이다. 클릭·키보드·스크린리더 활성화는 그대로다.
          onMouseDown={(e) => e.preventDefault()}
          disabled={!text.trim()}
          className="grid size-12 shrink-0 place-items-center rounded-full border border-brand-green bg-brand-green text-white transition-colors hover:bg-brand-green/85 disabled:cursor-not-allowed disabled:border-line disabled:bg-line disabled:text-ink-secondary"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="size-6"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.25"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M12 19V5M6.5 10.5 12 5l5.5 5.5" />
          </svg>
        </button>
      </div>
    </form>
  )
}
