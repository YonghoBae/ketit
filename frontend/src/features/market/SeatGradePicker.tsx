import { won } from '../../data/mockData'

/**
 * 공연 상세의 좌석 등급 선택. 행마다 등급과 정가를 싣고, 고르면 매물 목록을 서버에서 그 등급으로
 * 좁힌다(`GET /api/performances/{id}/listings?seatGrade=`, `PERF-BROWSE-002`).
 *
 * 판매 등록은 등급을 파싱한 공연에서 이 목록 안에서만 고르게 하므로(`GradePicker`) 매물의
 * `seatGrade`가 등급 이름과 그대로 맞는다. 등급별 매물 수는 적지 않는다 — 목록을 페이지로 받아
 * 전체 수를 알 수 없고, 받은 만큼만 세면 실제보다 적은 수가 그게 전부처럼 읽힌다.
 *
 * 등급이 하나면 고를 것이 없어 정가 한 줄만 그린다.
 */
export default function SeatGradePicker({
  grades,
  selected,
  onSelect,
}: {
  grades: [string, number][]
  selected: string | null
  onSelect: (grade: string | null) => void
}) {
  if (grades.length === 0) return null

  if (grades.length === 1) {
    const [[grade, price]] = grades
    return (
      <section aria-labelledby="grade-title" className="flex flex-col gap-2">
        <h3 id="grade-title" className="text-base font-extrabold text-ink">좌석 등급</h3>
        <p className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 rounded-md border border-line bg-surface px-4 text-sm">
          <span className="font-bold text-ink">{grade}</span>
          <span className="text-ink-secondary tabular-nums">정가 {won(price)}</span>
        </p>
      </section>
    )
  }

  // 회차 칩과 같은 시각 언어다 — 고른 것은 ink 바탕.
  const row = (grade: string | null, label: string, price: number | null) => {
    const pressed = selected === grade
    return (
      <button
        key={grade ?? ''}
        type="button"
        aria-pressed={pressed}
        onClick={() => onSelect(grade)}
        className={`flex min-h-11 w-full flex-wrap items-center justify-between gap-x-3 gap-y-0.5 rounded-md border px-4 py-2 text-left text-sm ${pressed ? 'border-ink bg-ink text-surface' : 'border-line bg-surface text-ink'}`}
      >
        <span className="min-w-0 font-bold break-words">{label}</span>
        {price !== null && (
          <span className={`whitespace-nowrap tabular-nums ${pressed ? 'text-surface/80' : 'text-ink-secondary'}`}>정가 {won(price)}</span>
        )}
      </button>
    )
  }

  return (
    <section aria-labelledby="grade-title" className="flex flex-col gap-2">
      <h3 id="grade-title" className="text-base font-extrabold text-ink">좌석 등급</h3>
      <div className="flex flex-col gap-2" role="group" aria-label="좌석 등급">
        {row(null, '전체', null)}
        {grades.map(([grade, price]) => row(grade, grade, price))}
      </div>
    </section>
  )
}
