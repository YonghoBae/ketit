export const categories = ['전체', '콘서트', '뮤지컬'] as const

/** 마켓 홈과 검색 화면이 같은 세그먼트를 각자 그리고 있었다. 목록이 갈라지면 두 화면의 분류가 달라진다. */
export default function CategoryTabs({
  value,
  onChange,
}: {
  /** 빈 문자열이 `전체`다 — URL에 남기지 않는 값이라 그대로 쓴다. */
  value: string
  onChange: (next: string) => void
}) {
  return (
    <div
      className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-md border border-line bg-soft p-1"
      role="group"
      aria-label="카테고리"
    >
      {categories.map((c) => {
        const next = c === '전체' ? '' : c
        const active = next === value
        return (
          <button
            key={c}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(next)}
            className={`min-h-[44px] shrink-0 rounded-sm px-5 text-sm ${
              active ? 'bg-surface font-bold text-ink' : 'font-medium text-ink-secondary'
            }`}
          >
            {c}
          </button>
        )
      })}
    </div>
  )
}
