/**
 * 장르 칩 한 줄. **마켓 홈과 검색 화면이 같이 쓴다.**
 *
 * 값을 코드에 두지 않는다 — 장르를 정하는 곳은 KOPIS다(`PERF-BROWSE-003`·`SRCH-FLT-010`).
 * 마켓 홈 탭이 `콘서트`·`뮤지컬`로 고정돼 있었고 적재분에 그 두 장르가 없어서 두 탭이
 * 언제나 빈 목록이었다(S15P21B105-138).
 *
 * 세는 축은 화면마다 다르다. 마켓 홈은 공연 수, 검색은 매물 수다 — 각 화면 목록의 단위가
 * 다르기 때문이며 같은 장르에 두 숫자가 다른 것이 정상이다. 그래서 이 부품은 숫자의 뜻을
 * 정하지 않고 받은 값을 그대로 그린다.
 *
 * 칩 순서는 선택과 무관하다. 고른 칩을 맨 앞으로 옮기던 때에는 누를 때마다 줄 전체가
 * 튀었다 — 칩이 다 보이는 화면에서는 이득이 없고 튀는 것만 남았다. 원래 걱정이던
 * "화면 밖으로 나간 칩은 끌 방법이 없다"는 누른 칩을 보이게 스크롤해 푼다.
 */
export type GenreOption = { value: string; label: string; count: number }

export default function GenreChips({
  options,
  selected,
  onToggle,
  label = '장르',
  showCount = true,
}: {
  options: GenreOption[]
  selected: string[]
  onToggle: (value: string) => void
  label?: string
  /**
   * 건수를 칩에 적을지. 기본은 켠다(검색 화면이 쓰는 값). `PopularShelfSection`은 끈다 —
   * 거기 건수는 공연 수인데 선반은 조회수 상위 몇 장만 보여줘서, `뮤지컬 12`처럼 칩 숫자가
   * 선반 카드 수와 맞지 않는다(S15P21B105-200 최종 리뷰 I3).
   */
  showCount?: boolean
}) {
  if (options.length === 0) return null

  // 건수 많은 순. 이름순이면 가장 많은 장르가 오른쪽으로 밀려 안 보인다.
  const sorted = [...options].sort((a, b) => b.count - a.count)

  return (
    <div
      className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      role="group"
      aria-label={label}
    >
      {sorted.map((genre) => {
        const on = selected.includes(genre.value)
        return (
          <button
            key={genre.value}
            type="button"
            aria-pressed={on}
            onClick={(e) => {
              // 줄 밖에 걸친 칩을 눌렀으면 보이게 끌어온다. 순서를 바꾸는 대신 시야를 옮긴다.
              e.currentTarget.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
              onToggle(genre.value)
            }}
            className={`flex min-h-11 shrink-0 items-center gap-1.5 rounded-pill border px-4 text-sm transition-colors duration-200 ease-out ${
              on ? 'border-green-deep bg-green-soft font-bold text-brand-green' : 'border-line bg-surface text-ink hover:bg-soft'
            }`}
          >
            {genre.label}
            {showCount && <span className={`text-xs tabular-nums ${on ? 'text-brand-green' : 'text-ink-secondary'}`}>{genre.count}</span>}
          </button>
        )
      })}
    </div>
  )
}
