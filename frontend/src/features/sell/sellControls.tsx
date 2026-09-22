import { useState } from 'react'
import { performanceTitle } from '../market/performanceTitle'
import type { ReactNode } from 'react'
import type { PerformanceSummary } from '../../api'
import { won } from '../../data/mockData'
import Button from '../common/Button'
import Modal from '../common/Modal'
import { CheckIcon, ChevronLeftIcon } from '../../AppShell/icons'

/**
 * 판매 등록 위저드의 고르기 부품. 원칙은 하나다 — 타이핑은 좌석 번호와 가격만, 나머지는
 * 고른다. 회차·등급·매수·전달 방법을 자유 입력으로 받던 예전 폼은 `mm/dd/yyyy` 같은
 * 브라우저 기본 컨트롤과 "쉼표로 구분" 안내로 채워져 판매자가 화면을 읽어야 했다.
 */

export const chipClass = (on: boolean) =>
  `inline-flex min-h-11 items-center gap-1 rounded-pill border px-4 text-sm font-bold transition-colors disabled:opacity-50 ${on ? 'border-ink bg-ink text-white' : 'border-line bg-surface text-ink active:bg-soft'}`
export const tileClass = (on: boolean) =>
  `grid content-start gap-1 rounded-md border p-4 text-left disabled:opacity-50 ${on ? 'border-ink bg-ink text-white' : 'border-line bg-surface text-ink active:bg-soft'}`
export const fieldClass = 'min-h-12 w-full min-w-0 rounded-md border border-line bg-surface px-3 text-base text-ink tabular-nums disabled:bg-soft'

/** 'YYYY-MM-DDTHH:mm'(한국시) → '10/18(일) 13:15'. 앱의 다른 화면 표기(`8/25(화) 19:30`)와 같다. */
export function sessionLabel(value: string): string {
  const m = value.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/)
  if (!m) return value.replace('T', ' ')
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  return `${Number(m[2])}/${Number(m[3])}(${'일월화수목금토'[d.getDay()]}) ${m[4]}:${m[5]}`
}

/** '2026-12-24' → '12/24(목)'. 날짜 칸 트리거에 쓴다 — `2026-12-24`를 그대로 보이면 앱의 다른 표기와 어긋난다. */
export function dateLabel(value: string): string {
  const m = value.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!m) return value
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  return `${Number(m[2])}/${Number(m[3])}(${WEEKDAYS[d.getDay()]})`
}

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']
const isoDate = (year: number, month: number, day: number) => `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`

/**
 * 시트로 고르는 칸. 트리거는 앱이 그린 버튼이고 고르는 화면은 바텀시트다.
 *
 * 네이티브 `date`·`time`·`select`은 iOS에서 휠, 안드로이드에서 다이얼로그, 데스크톱에서
 * 로케일에 따라 `mm/dd/yyyy`와 AM/PM으로 뜬다. Firefox는 날짜 피커가 아예 없다. 같은 앱이
 * 기기마다 다른 앱처럼 보였다. 시트는 어디서나 같은 화면이고, 항목 개수와 이름 길이도
 * 시트가 스크롤로 흡수한다 — 셀렉트에 맡겼던 이유(등급 개수를 앱이 모른다)를 그대로 가져간다.
 */
export function PickerField({ label, text, placeholder, title, invalid, disabled, children }: {
  label: string
  text: string
  placeholder: string
  title?: string
  invalid?: boolean
  disabled?: boolean
  children: (close: () => void) => ReactNode
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" aria-label={label} aria-invalid={invalid ? true : undefined} aria-haspopup="dialog" disabled={disabled}
        className={`${fieldClass} flex items-center justify-between gap-2 text-left`} onClick={() => setOpen(true)}>
        <span className={`truncate ${text ? 'text-ink' : 'text-ink-secondary'}`}>{text || placeholder}</span>
        <ChevronLeftIcon className="size-4 shrink-0 -rotate-90 text-ink-secondary" aria-hidden="true" />
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title={title ?? label} placement="bottom">{children(() => setOpen(false))}</Modal>
    </>
  )
}

/** 공연 기간 밖은 아예 누를 수 없는 달력. 기간 밖 회차는 어차피 검증이 막는데, 막고 나서 알려주는 것보다 못 고르게 하는 쪽이 짧다. */
export function DatePicker({ value, min, max, onPick }: { value: string; min?: string; max?: string; onPick: (date: string) => void }) {
  const today = new Date()
  const base = value || min || isoDate(today.getFullYear(), today.getMonth(), today.getDate())
  const [cursor, setCursor] = useState({ year: Number(base.slice(0, 4)), month: Number(base.slice(5, 7)) - 1 })
  const move = (delta: number) => setCursor(({ year, month }) => {
    const next = new Date(year, month + delta, 1)
    return { year: next.getFullYear(), month: next.getMonth() }
  })
  const lead = new Date(cursor.year, cursor.month, 1).getDay()
  const days = new Date(cursor.year, cursor.month + 1, 0).getDate()
  const outside = (date: string) => Boolean((min && date < min) || (max && date > max))
  return (
    <div className="grid gap-3">
      <div className="flex items-center justify-between">
        <button type="button" aria-label="이전 달" className="grid size-11 place-items-center rounded-pill active:bg-soft disabled:opacity-30"
          disabled={Boolean(min && isoDate(cursor.year, cursor.month, 1) <= min)} onClick={() => move(-1)}><ChevronLeftIcon className="size-5" /></button>
        <p className="text-base font-extrabold text-ink tabular-nums">{cursor.year}년 {cursor.month + 1}월</p>
        <button type="button" aria-label="다음 달" className="grid size-11 place-items-center rounded-pill active:bg-soft disabled:opacity-30"
          disabled={Boolean(max && isoDate(cursor.year, cursor.month, days) >= max)} onClick={() => move(1)}><ChevronLeftIcon className="size-5 rotate-180" /></button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs text-ink-secondary" aria-hidden="true">{WEEKDAYS.map((day) => <span key={day}>{day}</span>)}</div>
      <div className="grid grid-cols-7 gap-1" role="grid" aria-label="날짜">
        {Array.from({ length: lead }, (_, index) => <span key={`lead-${index}`} />)}
        {Array.from({ length: days }, (_, index) => {
          const date = isoDate(cursor.year, cursor.month, index + 1)
          const on = date === value
          return <button key={date} type="button" role="gridcell" aria-label={date} aria-selected={on} disabled={outside(date)}
            className={`grid aspect-square place-items-center rounded-md text-sm font-bold tabular-nums disabled:opacity-25 ${on ? 'bg-ink text-white' : 'text-ink active:bg-soft'}`}
            onClick={() => onPick(date)}>{index + 1}</button>
        })}
      </div>
    </div>
  )
}

/** 시·분 두 줄. 공연 시작 시각은 5분 단위를 벗어나지 않는다. */
export function TimePicker({ value, onPick, onDone }: { value: string; onPick: (time: string) => void; onDone: () => void }) {
  const hour = value.slice(0, 2)
  const minute = value.slice(3, 5)
  const cell = (on: boolean) => `grid min-h-11 place-items-center rounded-md border text-sm font-bold tabular-nums ${on ? 'border-ink bg-ink text-white' : 'border-line bg-surface text-ink active:bg-soft'}`
  return (
    <div className="grid gap-4">
      <div className="grid gap-2">
        <Label>시</Label>
        <div className="grid grid-cols-6 gap-2" role="radiogroup" aria-label="시">
          {Array.from({ length: 24 }, (_, index) => String(index).padStart(2, '0')).map((hh) => (
            <button key={hh} type="button" role="radio" aria-checked={hh === hour} className={cell(hh === hour)} onClick={() => onPick(`${hh}:${minute || '00'}`)}>{hh}</button>
          ))}
        </div>
      </div>
      <div className="grid gap-2">
        <Label>분</Label>
        <div className="grid grid-cols-6 gap-2" role="radiogroup" aria-label="분">
          {Array.from({ length: 12 }, (_, index) => String(index * 5).padStart(2, '0')).map((mm) => (
            <button key={mm} type="button" role="radio" aria-checked={mm === minute} className={cell(mm === minute)} onClick={() => onPick(`${hour || '00'}:${mm}`)}>{mm}</button>
          ))}
        </div>
      </div>
      <Button onClick={onDone}>확인</Button>
    </div>
  )
}

export function StepBar({ steps, current }: { steps: string[]; current: number }) {
  return (
    <div className="grid gap-2">
      <ol className="flex gap-1" aria-label="진행 단계">
        {steps.map((label, index) => (
          <li key={label} className={`h-1 flex-1 rounded-pill ${index <= current ? 'bg-ink' : 'bg-line'}`} aria-current={index === current ? 'step' : undefined}>
            <span className="sr-only">{label}</span>
          </li>
        ))}
      </ol>
      {/* 막대만 있으면 몇 단계 중 몇 번째인지 화면에서 읽을 수 없다 — 단계 이름은 sr-only였다. */}
      <p className="text-xs text-ink-secondary tabular-nums">{current + 1}/{steps.length} {steps[current]}</p>
    </div>
  )
}

export function Question({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <div className="grid gap-1">
      <h2 className="text-2xl font-extrabold tracking-[-0.02em] text-ink text-balance">{children}</h2>
      {sub && <p className="text-sm text-ink-secondary">{sub}</p>}
    </div>
  )
}

export function Label({ children, hint }: { children: ReactNode; hint?: string }) {
  return <p className="text-sm font-bold text-ink">{children}{hint && <span className="font-normal text-ink-secondary"> · {hint}</span>}</p>
}

/** 검색 결과 한 줄. 포스터·제목·장르·공연장·기간을 다 보여야 같은 제목의 재공연을 가른다. */
export function ShowCard({ show, selected, onClick, action }: { show: PerformanceSummary; selected?: boolean; onClick?: () => void; action?: ReactNode }) {
  const body = (
    <>
      {/* `width`/`height`는 비율을 미리 알려 포스터가 늦게 와도 줄이 덜컹이지 않게 한다.
          검색 결과는 스무 줄까지 오므로 화면 밖 포스터는 지연 로드한다. */}
      {show.posterUrl ? <img src={show.posterUrl} alt="" width={48} height={64} loading="lazy" decoding="async" className="h-16 w-12 shrink-0 rounded-sm bg-soft object-cover" /> : <span className="h-16 w-12 shrink-0 rounded-sm bg-soft" aria-hidden="true" />}
      <span className="min-w-0 flex-1 text-left">
        <span className="block truncate text-base font-bold text-ink">{performanceTitle(show.title, show.venueName)}</span>
        <span className="block text-xs text-ink-secondary">{show.genre} · {show.venueName}</span>
        <span className="block text-xs text-ink-secondary tabular-nums">{show.startsOn.replaceAll('-', '.')} ~ {show.endsOn.replaceAll('-', '.')}</span>
      </span>
      {action && <span className="shrink-0">{action}</span>}
    </>
  )
  /* `min-w-0` — 제목이 `truncate`(= `white-space: nowrap`)라 이 카드의 min-content가 공연명
     전체 길이가 된다. 그리드·플렉스 항목의 기본 `min-width: auto`가 그 길이를 그대로 트랙
     너비로 쓰기 때문에, 없으면 실제 KOPIS 제목('서초문화재단 X 르 보야즈 보칼레 앙상블 …')
     에서 카드가 화면 밖으로 벌어지고 아래 회차·날짜 입력까지 같이 잘린다. 호출부가 아니라
     여기서 막는다 — 카드를 어디에 놓든 같은 문제가 난다. */
  const frame = `flex w-full min-w-0 items-center gap-3 rounded-md border bg-surface p-3 ${selected ? 'border-ink' : 'border-line'}`
  return onClick ? <button type="button" onClick={onClick} className={`${frame} active:bg-soft`}>{body}</button> : <div className={frame}>{body}</div>
}

export function Stepper({ label, value, min = 1, max = 99, onChange }: { label: string; value: string; min?: number; max?: number; onChange: (next: string) => void }) {
  const n = Number(value)
  const step = (delta: number) => onChange(String(Math.min(max, Math.max(min, (Number.isFinite(n) ? n : min) + delta))))
  return (
    <div className="flex items-center rounded-pill border border-line bg-surface">
      <button type="button" aria-label={`${label} 줄이기`} className="grid size-11 place-items-center text-lg" onClick={() => step(-1)}>−</button>
      <input aria-label={label} type="text" inputMode="numeric" value={value} onChange={(event) => onChange(event.target.value)} className="w-12 border-0 bg-transparent text-center text-base font-extrabold text-ink tabular-nums" />
      <button type="button" aria-label={`${label} 늘리기`} className="grid size-11 place-items-center text-lg" onClick={() => step(1)}>+</button>
    </div>
  )
}

/**
 * 좌석 번호 칸 = 매수. 예전엔 "매수만큼 쉼표로 구분해서 입력" 한 칸이었다. 값은 여전히
 * 쉼표 문자열 하나(`draft.numbers`)라 검증·페이로드는 그대로다.
 */
export function NumberCells({ label, value, count, onChange }: { label: string; value: string; count: number; onChange: (next: string) => void }) {
  const cells = value.split(',').map((part) => part.trim())
  const size = Math.max(1, Math.min(count, 20))
  const shown = Array.from({ length: size }, (_, index) => cells[index] ?? '')
  const update = (index: number, next: string) => onChange(shown.map((cell, i) => (i === index ? next : cell)).join(', '))
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(64px,1fr))] gap-2">
      {shown.map((cell, index) => (
        <input key={index} aria-label={`${label} ${index + 1}`} inputMode="numeric" maxLength={6} value={cell} onChange={(event) => update(index, event.target.value)} className={`${fieldClass} text-center`} />
      ))}
    </div>
  )
}

export function ChoiceChips<T extends string>({ options, value, onToggle, label, multiple = false }: { options: ReadonlyArray<readonly [T, string]>; value: T | T[]; onToggle: (next: T) => void; label?: string; multiple?: boolean }) {
  const on = (option: T) => (Array.isArray(value) ? value.includes(option) : value === option)
  return (
    <div className="flex flex-wrap gap-2" role={multiple ? 'group' : 'radiogroup'} aria-label={label}>
      {options.map(([option, label]) => (
        <button key={option} type="button" role={multiple ? undefined : 'radio'} aria-pressed={multiple ? on(option) : undefined} aria-checked={multiple ? undefined : on(option)} className={chipClass(on(option))} onClick={() => onToggle(option)}>
          {multiple && on(option) && <CheckIcon className="size-4" />}{label}
        </button>
      ))}
    </div>
  )
}

/** 타일로 바로 보여줄 최대 등급 수. 3줄(2열)까지는 화면을 밀어내지 않는다. */
const INLINE_GRADES = 6

/**
 * 켜고 끄는 칸 하나. `연석`·`가격제안 허용`이 네이티브 체크박스였는데, 칩과 타일로 채운
 * 화면에서 혼자 OS 모양으로 떠 있었고 터치 영역도 상자 크기(16px)였다. 칩과 같은 모양·
 * 같은 높이로 맞춘다 — `전달 방법`의 복수 선택 칩이 이미 같은 방식으로 체크를 그린다.
 */
export function ToggleChip({ label, on, onToggle, disabled }: { label: string; on: boolean; onToggle: (next: boolean) => void; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on} disabled={disabled} className={chipClass(on)} onClick={() => onToggle(!on)}>
      {on && <CheckIcon className="size-4" />}{label}
    </button>
  )
}

export function GradePicker({ grades, value, error, onPick }: { grades: { name: string; faceValue: number }[]; value: string; error?: string; onPick: (name: string) => void }) {
  const unknown = value && !grades.some((grade) => grade.name === value)
  const picked = grades.find((grade) => grade.name === value)
  // 오류일 때 첫 타일에 `aria-invalid`를 건다 — `focusFirstError`가 잡을 수 있는 건 포커스되는
  // 요소뿐이고, 타일로 펼친 동안에는 셀렉트처럼 표시를 걸어 둘 칸 하나가 따로 없다.
  const row = (grade: { name: string; faceValue: number }, close?: () => void, invalid?: boolean) => (
    <button key={grade.name} type="button" role={close ? undefined : 'radio'} aria-checked={close ? undefined : grade.name === value} aria-pressed={close ? grade.name === value : undefined} aria-invalid={invalid ? true : undefined}
      className={`${tileClass(grade.name === value)} min-h-14 min-w-0`} onClick={() => { onPick(grade.name); close?.() }}>
      <span className="break-words text-base font-extrabold">{grade.name}</span>
      <span className={`text-xs tabular-nums ${grade.name === value ? 'opacity-80' : 'text-ink-secondary'}`}>{won(grade.faceValue)}</span>
    </button>
  )
  /* 등급 개수는 KOPIS가 정한다 — 2개일 수도, 내한공연처럼 VIP 패키지까지 붙어 12개일 수도 있다.
     그래서 컨트롤을 개수로 가른다. 몇 개 안 되면 타일로 펼쳐 한 번에 누르고(시트를 여는 탭이
     순손해다), 화면을 밀어낼 만큼 많아지면 그때만 시트로 접는다. 셀렉트로 두었던 동안에는
     2개짜리 공연에서도 OS 피커가 떴고, `option` 안의 정가는 긴 이름에서 잘려 사라졌다. */
  return (
    <div className="grid gap-2">
      {grades.length <= INLINE_GRADES
        ? <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="좌석 등급">{grades.map((grade, index) => row(grade, undefined, index === 0 && Boolean(error)))}</div>
        : <PickerField label="좌석 등급" title="좌석 등급 고르기" text={picked ? `${picked.name} · ${won(picked.faceValue)}` : value} placeholder="등급을 골라주세요" invalid={Boolean(error)}>
            {(close) => <div className="grid grid-cols-2 gap-2">{grades.map((grade) => row(grade, close))}</div>}
          </PickerField>}
      {unknown && <p role="alert" className="text-sm text-red-800">티켓에서 읽은 등급 <b>{value}</b>은 이 공연 등급표에 없어요. 공연 등급을 다시 선택해주세요.</p>}
      {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
    </div>
  )
}

export function SaleTypeTiles({ value, onPick, disabled }: { value: 'NORMAL' | 'DUTCH'; onPick: (next: 'NORMAL' | 'DUTCH') => void; disabled?: boolean }) {
  const options = [['NORMAL', '일반 판매'], ['DUTCH', '자동인하']] as const
  return (
    <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="판매 방식">
      {options.map(([option, title]) => (
        <button key={option} type="button" role="radio" aria-checked={value === option} disabled={disabled} className={`${tileClass(value === option)} min-h-14 place-items-center`} onClick={() => onPick(option)}>
          <span className="text-base font-extrabold">{title}</span>
        </button>
      ))}
    </div>
  )
}

/** 자동인하 결과를 문장과 막대로. 숫자 네 개를 조합해 머릿속으로 그리게 하지 않는다. */
export function DutchPreview({ startPrice, floorPrice, stepAmount, stepIntervalMin }: { startPrice: string; floorPrice: string; stepAmount: string; stepIntervalMin: string }) {
  const start = Number(startPrice), floor = Number(floorPrice), step = Number(stepAmount), every = Number(stepIntervalMin)
  if (![start, floor, step, every].every((n) => Number.isFinite(n) && n > 0) || floor > start) return null
  const drops = Math.ceil((start - floor) / step)
  const minutes = drops * every
  const duration = minutes >= 1440 ? `${Math.round(minutes / 144) / 10}일` : minutes >= 60 ? `${Math.round(minutes / 6) / 10}시간` : `${minutes}분`
  const interval = every % 1440 === 0 ? `${every / 1440}일` : every % 60 === 0 ? `${every / 60}시간` : `${every}분`
  return (
    <div className="grid gap-1 rounded-md bg-green-soft p-3 text-sm text-ink" role="status">
      <p>{interval}마다 {won(step)}씩 · 약 {duration} 뒤 <strong>{won(floor)}</strong>에서 멈춤</p>
      <div className="mt-1 h-2 rounded-pill bg-[linear-gradient(to_right,var(--color-ink),var(--color-brand-green))]" aria-hidden="true" />
      <div className="flex justify-between text-xs text-ink-secondary tabular-nums" aria-hidden="true"><span>{won(start)}</span><span>{won(floor)}</span></div>
    </div>
  )
}
