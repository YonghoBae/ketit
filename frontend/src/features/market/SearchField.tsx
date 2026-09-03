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
  return (
    <label className="flex items-center gap-2 rounded-md border border-line bg-surface px-3 focus-within:outline focus-within:outline-2 focus-within:outline-green-deep focus-within:outline-offset-2">
      <SearchIcon className="size-5 shrink-0 text-ink-secondary" />
      <span className="sr-only">{label}</span>
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={label}
        maxLength={maxLength}
        className="min-h-[44px] w-full min-w-0 bg-transparent text-base text-ink placeholder:text-ink-secondary focus-visible:outline-none [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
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
  )
}
