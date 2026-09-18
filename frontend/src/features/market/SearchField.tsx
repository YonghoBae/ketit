import { useEffect, useRef, useState } from 'react'
import { SearchIcon } from '../../AppShell/icons'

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
  placeholder,
  label = '공연 검색',
  maxLength,
}: {
  value: string
  onChange: (next: string) => void
  placeholder: string
  label?: string
  maxLength?: number
}) {
  const [draft, setDraft] = useState(value)
  const composing = useRef(false)

  useEffect(() => {
    if (!composing.current) setDraft(value)
  }, [value])

  useEffect(() => {
    if (composing.current || draft === value) return
    const timer = window.setTimeout(() => onChange(draft), 250)
    return () => window.clearTimeout(timer)
  }, [draft, onChange, value])

  const commit = (next: string) => {
    setDraft(next)
    onChange(next)
  }

  return (
    // <form>이 아니다. 판매 등록처럼 폼 안에 들어가면 form 안의 form이 되어 Enter가 바깥 폼을
    // 기본 제출시켰다(/sell? 로 통째 리로드, 2026-09-18). Enter는 아래 onKeyDown이 직접 처리한다.
    <div role="search">
    <label className="flex items-center gap-2 rounded-md border border-line bg-surface px-3 focus-within:outline focus-within:outline-2 focus-within:outline-brand-green-strong focus-within:outline-offset-2">
      <SearchIcon className="size-5 shrink-0 text-ink-secondary" />
      <span className="sr-only">{label}</span>
      <input
        type="search"
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onCompositionStart={() => { composing.current = true }}
        onCompositionEnd={(event) => {
          composing.current = false
          commit(event.currentTarget.value)
        }}
        onKeyDown={(event) => {
          if (event.key !== 'Enter') return
          event.preventDefault()
          if (!composing.current && !event.nativeEvent.isComposing) commit(draft)
        }}
        placeholder={placeholder}
        aria-label={label}
        maxLength={maxLength}
        className="min-h-[44px] w-full min-w-0 bg-transparent text-base text-ink placeholder:text-ink-secondary focus-visible:outline-none [&::-webkit-search-cancel-button]:hidden"
      />
      {draft && (
        <button
          type="button"
          onClick={() => commit('')}
          aria-label="검색어 지우기"
          className="grid size-7 shrink-0 place-items-center rounded-full bg-soft text-ink-secondary"
        >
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
        </button>
      )}
    </label>
    </div>
  )
}
