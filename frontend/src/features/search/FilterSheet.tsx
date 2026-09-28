import { useState } from 'react'
import type { SearchFilters } from '../../api/catalog'
import { useFilterOptions, type FilterOption, type FilterOptionSet } from '../../api/useFilterOptions'
import Button from '../common/Button'
import Modal from '../common/Modal'

/**
 * 검색 필터. 항목은 `SRCH-FLT-001`이 정한 열 개 닫힌 집합이며 여기서 늘리지 않는다.
 * 검색어는 화면 상단의 검색창이 담당하므로 이 시트에는 나머지 아홉 개가 있다.
 *
 * **값마다 건수를 보여준다.** 서버 집계가 이미 건수를 주므로, 누르기 전에 결과를 예상할 수
 * 있다. 건수 0인 값은 서버가 애초에 내려주지 않는다.
 *
 * 정렬 컨트롤은 없다 — 낮은가격순 하나뿐이다(`SRCH-FLT-002`).
 *
 * 초기화·적용은 시트 바닥에 고정한다(`Modal`의 `footer`). 적용 버튼은 **지금 초안으로 몇 건이
 * 나오는지**를 `N건 보기`로 말한다. 새 초안을 세는 동안에는 직전 건수를 그대로 둔다 —
 * 값을 누를 때마다 `적용`으로 바뀌었다 돌아와 버튼 글자가 계속 흔들렸다(2026-09-28).
 * 세지 못했으면(실패) 틀린 숫자를 두지 않고 숫자 없이 `적용`이다.
 */
export default function FilterSheet({ open, onClose, options, value, keyword, onApply }: {
  open: boolean
  onClose: () => void
  options: FilterOptionSet
  value: SearchFilters
  /** 화면 상단 검색어. 초안의 건수를 셀 때 같이 실어야 결과 화면과 같은 숫자가 나온다. */
  keyword?: string
  onApply: (next: SearchFilters) => void
}) {
  // 시트 안에서는 초안만 고치고, 적용을 눌러야 검색이 바뀐다. 고를 때마다 재검색하면
  // 목록이 뒤에서 계속 흔들리고 취소할 방법도 없어진다.
  // 초안은 열릴 때의 조건에서 시작한다. 닫힌 동안 본문에서 칩을 뺐을 수 있으므로
  // 호출자가 `key`로 이 컴포넌트를 다시 만들어 준다 — effect로 상태를 되돌리지 않는다.
  const [draft, setDraft] = useState<SearchFilters>(value)
  const patch = (next: Partial<SearchFilters>) => setDraft((current) => ({ ...current, ...next }))

  // 초안이 열 때의 조건 그대로면 화면이 이미 받은 건수를 쓴다 — 같은 질의를 두 번 보내지 않는다.
  // 바뀐 뒤에는 초안으로 따로 센다. 응답 전에는 `null`이라 버튼에서 숫자가 빠진다.
  const changed = JSON.stringify(draft) !== JSON.stringify(value)
  const { options: draftOptions, pending } = useFilterOptions({ ...draft, keyword }, open && changed)
  const total = changed ? draftOptions.totalCount : options.totalCount
  // 마지막으로 안 건수. 렌더 중에 맞추는 파생 상태라 effect가 한 박자 늦게 그리지 않는다.
  const [lastTotal, setLastTotal] = useState(total)
  if (total !== null && total !== lastTotal) setLastTotal(total)
  const counting = changed && pending
  const shown = total ?? (counting ? lastTotal : null)

  const toggle = <T extends string | number>(list: T[] | undefined, item: T) => {
    const current = list ?? []
    const next = current.includes(item) ? current.filter((v) => v !== item) : [...current, item]
    return next.length > 0 ? next : undefined
  }

  return (
    <Modal open={open} onClose={onClose} title="필터" placement="bottom" footer={
      <div className="flex gap-2">
        <Button variant="secondary" onClick={() => setDraft({})}>초기화</Button>
        <Button className="flex-1 tabular-nums" onClick={() => { onApply(draft); onClose() }}>
          {shown === null ? '적용' : `${shown.toLocaleString('ko-KR')}건 보기`}
        </Button>
      </div>
    }>
      <div className="flex flex-col gap-6">
        <Axis label="날짜" options={options.dates}>
          {(option) => (
            <Choice
              key={option.value}
              option={option}
              on={draft.dateFrom === option.value && draft.dateTo === option.value}
              // 날짜는 범위 조건이지만 고르는 것은 하루다. 양끝을 같이 맞춰 그 하루만 남긴다.
              onClick={() => patch(draft.dateFrom === option.value
                ? { dateFrom: undefined, dateTo: undefined }
                : { dateFrom: String(option.value), dateTo: String(option.value) })}
            />
          )}
        </Axis>

        <Axis label="시간대" options={options.timeSlots}>
          {(option) => (
            <Choice key={option.value} option={option} on={draft.time === option.value}
              onClick={() => patch({ time: draft.time === option.value ? undefined : option.value as SearchFilters['time'] })} />
          )}
        </Axis>

        <Axis label="좌석 등급" options={options.seatGrades}>
          {(option) => (
            <Choice key={`${option.seatType}-${option.value}`} option={option}
              on={(draft.seatGrades ?? []).includes(String(option.value))}
              onClick={() => patch({ seatGrades: toggle(draft.seatGrades, String(option.value)) })} />
          )}
        </Axis>

        <Axis label="층" options={options.floors}>
          {(option) => (
            <Choice key={option.value} option={option} on={(draft.floors ?? []).includes(Number(option.value))}
              onClick={() => patch({ floors: toggle(draft.floors, Number(option.value)) })} />
          )}
        </Axis>

        <Axis label="구역" options={options.zones}>
          {(option) => (
            <Choice key={option.value} option={option} on={(draft.zones ?? []).includes(String(option.value))}
              onClick={() => patch({ zones: toggle(draft.zones, String(option.value)) })} />
          )}
        </Axis>

        <Axis label="매수" options={options.quantities}>
          {(option) => (
            // 수량은 정확히 일치하는 매물만 나온다(SRCH-FLT-005). 2매를 고르면 3매 매물은 빠진다.
            <Choice key={option.value} option={option} on={draft.quantity === Number(option.value)}
              onClick={() => patch({ quantity: draft.quantity === Number(option.value) ? undefined : Number(option.value) })} />
          )}
        </Axis>

        <Axis label="전달 방법" options={options.deliveryMethods}>
          {(option) => (
            <Choice key={option.value} option={option} on={(draft.deliveryMethods ?? []).includes(String(option.value))}
              onClick={() => patch({ deliveryMethods: toggle(draft.deliveryMethods, String(option.value)) })} />
          )}
        </Axis>

        <div className="flex flex-col gap-2">
          <p className="text-sm font-bold text-ink">좌석 조건</p>
          <label className="flex min-h-11 items-center gap-2 text-sm text-ink">
            <input type="checkbox" checked={draft.adjacentOnly ?? false}
              onChange={(e) => patch({ adjacentOnly: e.target.checked || undefined })}
              className="size-5 accent-green-deep" />
            연석만 보기
            <span className="text-xs text-ink-secondary">판매자가 연석이라고 확인한 지정석만</span>
          </label>
          <label className="flex min-h-11 items-center gap-2 text-sm text-ink">
            <span className="shrink-0">앞번호 상한</span>
            <input type="number" min={1} inputMode="numeric" value={draft.maxFrontNumber ?? ''}
              onChange={(e) => patch({ maxFrontNumber: e.target.value ? Number(e.target.value) : undefined })}
              aria-label="앞번호 상한"
              className="h-11 w-24 rounded-md border border-line bg-surface px-3 text-sm tabular-nums" />
            <span className="text-xs text-ink-secondary">이 번호 이하인 좌석만</span>
          </label>
        </div>
      </div>
    </Modal>
  )
}

/** 값이 없는 축은 아예 그리지 않는다 — 빈 제목만 남으면 고를 것이 있다고 오해한다. */
function Axis({ label, options, children }: {
  label: string
  options: (FilterOption & { seatType?: string })[]
  children: (option: FilterOption & { seatType?: string }) => React.ReactNode
}) {
  if (options.length === 0) return null
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-bold text-ink">{label}</p>
      <div className="flex flex-wrap gap-2">{options.map(children)}</div>
    </div>
  )
}

function Choice({ option, on, onClick }: { option: FilterOption; on: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on}
      className={`flex min-h-11 items-center gap-1.5 rounded-pill border px-3.5 text-sm transition-colors duration-200 ease-out ${
        on ? 'border-green-deep bg-green-soft font-bold text-brand-green' : 'border-line bg-surface text-ink hover:bg-soft'}`}>
      {option.label}
      <span className={`text-xs tabular-nums ${on ? 'text-brand-green' : 'text-ink-secondary'}`}>{option.count}</span>
    </button>
  )
}
