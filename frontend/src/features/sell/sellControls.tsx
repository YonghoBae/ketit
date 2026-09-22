import { performanceTitle } from '../market/performanceTitle'
import type { ReactNode } from 'react'
import type { PerformanceSummary } from '../../api'
import { won } from '../../data/mockData'
import { CheckIcon } from '../../AppShell/icons'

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
      {action}
    </>
  )
  const frame = `flex w-full items-center gap-3 rounded-md border bg-surface p-3 ${selected ? 'border-ink' : 'border-line'}`
  return onClick ? <button type="button" onClick={onClick} className={`${frame} active:bg-soft`}>{body}</button> : <div className={frame}>{body}</div>
}

export function Stepper({ label, value, min = 1, max = 99, onChange }: { label: string; value: string; min?: number; max?: number; onChange: (next: string) => void }) {
  const n = Number(value)
  const step = (delta: number) => onChange(String(Math.min(max, Math.max(min, (Number.isFinite(n) ? n : min) + delta))))
  return (
    <div className="flex items-center rounded-pill border border-line bg-surface">
      <button type="button" aria-label={`${label} 줄이기`} className="grid size-11 place-items-center text-lg" onClick={() => step(-1)}>−</button>
      <input aria-label={label} type="number" inputMode="numeric" min={min} max={max} step={1} value={value} onChange={(event) => onChange(event.target.value)} className="w-12 border-0 bg-transparent text-center text-base font-extrabold text-ink tabular-nums" />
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

export function ChoiceChips<T extends string>({ options, value, onToggle, multiple = false }: { options: ReadonlyArray<readonly [T, string]>; value: T | T[]; onToggle: (next: T) => void; multiple?: boolean }) {
  const on = (option: T) => (Array.isArray(value) ? value.includes(option) : value === option)
  return (
    <div className="flex flex-wrap gap-2" role={multiple ? 'group' : 'radiogroup'}>
      {options.map(([option, label]) => (
        <button key={option} type="button" role={multiple ? undefined : 'radio'} aria-pressed={multiple ? on(option) : undefined} aria-checked={multiple ? undefined : on(option)} className={chipClass(on(option))} onClick={() => onToggle(option)}>
          {multiple && on(option) && <CheckIcon className="size-4" />}{label}
        </button>
      ))}
    </div>
  )
}

export function GradeTiles({ grades, value, onPick }: { grades: { name: string; faceValue: number }[]; value: string; onPick: (name: string) => void }) {
  const unknown = value && !grades.some((grade) => grade.name === value)
  return (
    <div className="grid gap-2">
      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="좌석 등급">
        {grades.map((grade) => (
          <button key={grade.name} type="button" role="radio" aria-checked={value === grade.name} className={`${tileClass(value === grade.name)} min-h-14`} onClick={() => onPick(grade.name)}>
            <span className="break-words text-base font-extrabold">{grade.name}</span>
            <span className={`text-xs tabular-nums ${value === grade.name ? 'opacity-80' : 'text-ink-secondary'}`}>{won(grade.faceValue)}</span>
          </button>
        ))}
      </div>
      {unknown && <p role="alert" className="text-sm text-red-800">티켓에서 읽은 등급 <b>{value}</b>은 이 공연 등급표에 없어요. 공연 등급을 다시 선택해주세요.</p>}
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
