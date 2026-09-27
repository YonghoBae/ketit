import { useEffect, useRef, useState } from 'react'
import { SearchIcon } from '../../AppShell/icons'
import { limitText } from '../common/textLength'

/**
 * 마켓 홈과 검색 화면이 쓰는 공통 검색창. 두 화면이 각자 그리던 것을 합쳤다 —
 * 홈은 아이콘도 지우기도 없었고, 검색은 아이콘만 있고 placeholder가 13px 잘렸다.
 *
 * `type="search"`의 네이티브 지우기 버튼은 데스크톱 크롬에만 있고 iOS Safari엔
 * 없다. 모바일 우선이라 직접 그리고, 크롬 것은 숨겨 두 개가 겹치지 않게 한다.
 */
export default function SearchField({
  value,
  onChange,
  onDraftChange,
  onSubmit,
  placeholder,
  label = '공연 검색',
  maxLength = 200,
  live = true,
  autoFocus = false,
}: {
  value: string
  onChange: (next: string) => void
  /** Immediate input notification for unsaved-form guards, before search debounce. */
  onDraftChange?: (next: string) => void
  onSubmit?: (query: string) => void
  placeholder: string
  label?: string
  maxLength?: number
  live?: boolean
  autoFocus?: boolean
}) {
  const [draft, setDraft] = useState(value)
  const composing = useRef(false)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!composing.current) setDraft(value)
  }, [value])

  useEffect(() => {
    if (!live || composing.current || draft === value) return
    const timer = window.setTimeout(() => onChange(draft), 250)
    return () => window.clearTimeout(timer)
  }, [draft, live, onChange, value])

  const submit = () => {
    if (composing.current) return
    // 제출하면 포커스를 놓는다. 모바일에서 키보드가 그대로 떠 있으면 방금 받은 결과를
    // 절반쯤 가리고, 입력에 포커스가 있는 동안 챗봇 FAB도 숨는다(`FloatingButtons`).
    input.current?.blur()
    onSubmit?.(draft.trim())
    if (!onSubmit) onChange(draft)
  }

  const clear = () => {
    composing.current = false
    onChange('')
    onDraftChange?.('')
    onSubmit?.('')
    setDraft('')
  }

  const finishComposition = (next: string) => {
    composing.current = false
    setDraft(next)
    if (live) onChange(next)
  }

  return (
    // <form>이 아니다. 판매 등록처럼 폼 안에 들어가면 form 안의 form이 되어 Enter가 바깥 폼을
    // 기본 제출시켰다(/sell? 로 통째 리로드, 2026-09-18). Enter는 아래 onKeyDown이 직접 처리한다.
    <div role="search">
    <label className="flex items-center gap-2 rounded-md border border-line bg-surface px-3 focus-within:outline focus-within:outline-2 focus-within:outline-brand-green-strong focus-within:outline-offset-2">
      <SearchIcon className="size-5 shrink-0 text-ink-secondary" />
      <span className="sr-only">{label}</span>
      <input
        ref={input}
        type="search"
        value={draft}
        onChange={(event) => {
          const next = limitText(event.target.value, maxLength)
          setDraft(next)
          onDraftChange?.(next)
        }}
        onCompositionStart={() => { composing.current = true }}
        onCompositionEnd={(event) => {
          finishComposition(limitText(event.currentTarget.value, maxLength))
        }}
        onKeyDown={(event) => {
          if (event.key !== 'Enter') return
          event.preventDefault()
          if (!composing.current && !event.nativeEvent.isComposing) submit()
        }}
        placeholder={placeholder}
        aria-label={label}
        maxLength={maxLength}
        autoFocus={autoFocus}
        className="min-h-[44px] w-full min-w-0 bg-transparent text-base text-ink placeholder:text-ink-secondary focus-visible:outline-none [&::-webkit-search-cancel-button]:hidden"
      />
      {draft && (
        <button
          type="button"
          onClick={clear}
          aria-label="검색어 지우기"
          className="-mx-2 grid size-11 shrink-0 place-items-center text-ink-secondary"
        >
          {/* 보이는 원은 28px 그대로 두고 버튼 상자만 44px로 키운다(MOBILE_UI.md). */}
          <span className="grid size-7 place-items-center rounded-full bg-soft">
          <svg
            viewBox="0 0 24 24"
            width={14}
            height={14}
            fill="none"
            stroke="currentColor"
            strokeWidth={2.5}
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
          </span>
        </button>
      )}
      <button
        type="button"
        onClick={submit}
        aria-label="검색 실행"
        className="-mr-1 grid size-11 shrink-0 place-items-center rounded-full text-brand-green transition-colors hover:bg-green-soft"
      >
        <SearchIcon className="size-5" />
      </button>
    </label>
    </div>
  )
}
