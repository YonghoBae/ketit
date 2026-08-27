import type { SessionBoard } from '../../data/mockData'

const base =
  'flex min-h-[68px] w-[104px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-md border-2 px-2 py-2 text-center'

/**
 * 원본 detail `.round-picker`. 선택하면 화면의 회차 표시가 바뀐다. 가격·주문은
 * 이 매물 기준 그대로다 (프로토타입 — 회차별 매물 목록은 아직 없다).
 * `매물 없음` 회차는 선택할 수 없다.
 */
export default function RoundPicker({
  board,
  selected,
  onSelect,
}: {
  board: SessionBoard
  selected: string
  onSelect: (id: string) => void
}) {
  return (
    <section aria-labelledby="round-picker-title" className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-2">
        <h3 id="round-picker-title" className="text-sm font-bold text-ink">
          회차 선택
        </h3>
        <span className="text-xs text-ink-secondary">{board.note}</span>
      </div>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:px-0">
        {board.sessions.map((session) => {
          const on = session.id === selected
          return (
            <button
              key={session.id}
              type="button"
              disabled={session.soldOut}
              aria-pressed={on}
              onClick={() => onSelect(session.id)}
              className={
                session.soldOut
                  ? `${base} cursor-not-allowed border-line bg-soft text-ink-secondary`
                  : on
                    ? `${base} border-green-deep bg-green-soft text-ink`
                    : `${base} border-line bg-surface text-ink`
              }
            >
              <span className="text-xs">{session.dayLabel}</span>
              <span className={on ? 'text-base font-extrabold' : 'text-base font-semibold'}>
                {session.timeLabel}
              </span>
              <span
                className={
                  session.soldOut ? 'text-xs text-ink-secondary' : 'text-xs text-green-deep'
                }
              >
                {session.lowestLabel}
              </span>
            </button>
          )
        })}
      </div>
      <p className="text-xs text-ink-secondary">
        지금 보고 있는 매물은 이 티켓의 회차예요. 다른 회차는 최저가만 미리 볼 수 있고, 매물
        목록은 다음 단계에서 연결돼요.
      </p>
    </section>
  )
}
