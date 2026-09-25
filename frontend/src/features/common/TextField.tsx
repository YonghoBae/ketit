import { useId, type ChangeEvent, type InputHTMLAttributes } from 'react'
import { limitText } from './textLength'

/**
 * `suffix`는 값 끝에 붙는 단위(`원`)다. 입력칸 안 오른쪽에 그리고 읽지 않는다(`aria-hidden`) —
 * 라벨·힌트가 이미 단위를 말하고, 읽게 두면 값을 읽을 때마다 단위가 따로 한 번 더 들린다.
 */
export default function TextField({ label, hint, error, id, className = '', maxLength, onChange, suffix, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; error?: string; suffix?: string }) {
  const generatedId = useId()
  const inputId = id ?? generatedId
  const description = [props['aria-describedby'], hint && `${inputId}-hint`, error && `${inputId}-error`].filter(Boolean).join(' ') || undefined
  const input = <input {...props} id={inputId} maxLength={maxLength} onChange={(event: ChangeEvent<HTMLInputElement>) => {
    const limited = limitText(event.currentTarget.value, maxLength)
    if (limited !== event.currentTarget.value) event.currentTarget.value = limited
    onChange?.(event)
  }} aria-invalid={error ? true : props['aria-invalid']} aria-describedby={description} className={`min-h-12 w-full min-w-0 rounded-md border bg-surface px-3 text-base text-ink [appearance:textfield] disabled:cursor-not-allowed disabled:bg-soft read-only:bg-soft read-only:text-ink-secondary [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none ${error ? 'border-red-700' : 'border-line'} ${suffix ? 'pr-9' : ''} ${className}`} />
  /* `content-start` — 이 칸이 가로로 나란한 다른 칸(`층`·`열`)과 그리드 한 줄을 이룰 때,
     오류 문장 길이가 서로 다르면 칸 높이가 어긋난다. 그리드 항목은 기본으로 줄 높이까지
     늘어나는데(`stretch`), 늘어난 몫이 안쪽 입력 줄로 흘러 들어가기 때문이다. 실측: `층`은
     오류가 두 줄(`층은 정수로 입력 / 해주세요.`)이라 입력칸이 48px에 머물고, 한 줄인 `열`은
     같은 입력칸이 그만큼 더 커져 둘이 다른 크기·다른 위치로 그려졌다. 위로 모아 붙인다. */
  return <div className="grid content-start gap-2">
    <label htmlFor={inputId} className="text-sm font-bold text-ink">{label}</label>
    {suffix ? <div className="relative min-w-0">{input}<span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-base text-ink-secondary">{suffix}</span></div> : input}
    {hint && <p id={`${inputId}-hint`} className="text-xs text-ink-secondary">{hint}</p>}
    {error && <p id={`${inputId}-error`} role="alert" className="text-sm text-red-800">{error}</p>}
  </div>
}
