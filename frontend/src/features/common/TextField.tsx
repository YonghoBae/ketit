import { useId, useState, type ChangeEvent, type InputHTMLAttributes } from 'react'
import { EyeIcon, EyeOffIcon } from '../../AppShell/icons'
import { limitText } from './textLength'

export default function TextField({ label, hint, error, id, className = '', maxLength, onChange, suffix, revealable = false, type, ...props }: InputHTMLAttributes<HTMLInputElement> & {
  label: string
  hint?: string
  error?: string
  /**
   * `suffix`는 값 끝에 붙는 단위(`원`)다. 입력칸 안 오른쪽에 그리고 읽지 않는다(`aria-hidden`) —
   * 라벨·힌트가 이미 단위를 말하고, 읽게 두면 값을 읽을 때마다 단위가 따로 한 번 더 들린다.
   */
  suffix?: string
  /**
   * `type="password"`에 보기 버튼을 붙인다. 휴대폰 키보드로 72자까지 치는 칸에서 오타를
   * 확인할 길이 없으면 가입은 확인 칸 불일치로, 로그인은 401로 끝난다. 카드 비밀번호
   * 앞 2자리처럼 옆 사람에게 보이면 안 되는 칸도 있어 기본값은 끈다.
   */
  revealable?: boolean
}) {
  const generatedId = useId()
  const inputId = id ?? generatedId
  const [revealed, setRevealed] = useState(false)
  const canReveal = revealable && type === 'password'
  /* 오류가 있으면 힌트를 숨긴다. 힌트는 규칙을 미리 알리는 말이고, 오류는 지금 값이 그 규칙의
     어디를 어겼는지 말하므로 둘을 같이 두면 같은 규칙이 회색·빨강으로 두 번 찍힌다(`1,000원 단위` +
     `…1,000원 단위로 입력해주세요.`). 화면 낭독기가 읽는 설명(`aria-describedby`)도 보이는 쪽만 가리킨다. */
  const shownHint = error ? undefined : hint
  const description = [props['aria-describedby'], shownHint && `${inputId}-hint`, error && `${inputId}-error`].filter(Boolean).join(' ') || undefined
  /* 오른쪽 끝 요소는 보기 버튼(44px)과 단위 두 가지다. 둘 다 있으면 단위를 버튼 왼쪽에
     세우고, 입력칸 오른쪽 안쪽 여백은 둘을 합친 만큼 비워 값이 그 아래로 들어가지 않게 한다. */
  const endPadding = canReveal ? (suffix ? 'pr-20' : 'pr-12') : suffix ? 'pr-9' : ''
  const input = <input {...props} id={inputId} type={canReveal && revealed ? 'text' : type} maxLength={maxLength} onChange={(event: ChangeEvent<HTMLInputElement>) => {
    const limited = limitText(event.currentTarget.value, maxLength)
    if (limited !== event.currentTarget.value) event.currentTarget.value = limited
    onChange?.(event)
  }} aria-invalid={error ? true : props['aria-invalid']} aria-describedby={description} className={`min-h-12 w-full min-w-0 rounded-md border bg-surface px-3 text-base text-ink [appearance:textfield] disabled:cursor-not-allowed disabled:bg-soft read-only:bg-soft read-only:text-ink-secondary [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none ${error ? 'border-red-700' : 'border-line'} ${endPadding} ${className}`} />
  /* `content-start` — 이 칸이 가로로 나란한 다른 칸(`층`·`열`)과 그리드 한 줄을 이룰 때,
     오류 문장 길이가 서로 다르면 칸 높이가 어긋난다. 그리드 항목은 기본으로 줄 높이까지
     늘어나는데(`stretch`), 늘어난 몫이 안쪽 입력 줄로 흘러 들어가기 때문이다. 실측: `층`은
     오류가 두 줄(`층은 정수로 입력 / 해주세요.`)이라 입력칸이 48px에 머물고, 한 줄인 `열`은
     같은 입력칸이 그만큼 더 커져 둘이 다른 크기·다른 위치로 그려졌다. 위로 모아 붙인다. */
  return <div className="grid content-start gap-2">
    <label htmlFor={inputId} className="text-sm font-bold text-ink">{label}</label>
    {suffix || canReveal
      ? <div className="relative min-w-0">
        {input}
        {suffix && <span aria-hidden="true" className={`pointer-events-none absolute inset-y-0 flex items-center text-base text-ink-secondary ${canReveal ? 'right-12' : 'right-3'}`}>{suffix}</span>}
        {/* 이름은 고정하고 상태는 `aria-pressed`가 말한다 — 누를 때마다 이름이 `숨기기`로 바뀌면
            화면 낭독기가 "숨기기, 눌림"처럼 이름과 상태가 서로를 뒤집어 읽는다. 버튼은 44px 정사각
            (MOBILE_UI.md)이고 입력칸 오른쪽 안쪽에 겹쳐 놓아 칸 폭을 줄이지 않는다. */}
        {canReveal && <button type="button" aria-label={`${label} 보기`} aria-pressed={revealed} aria-controls={inputId} disabled={props.disabled} onClick={() => setRevealed((value) => !value)} className="absolute inset-y-0 right-0.5 my-auto grid size-11 place-items-center rounded-md text-ink-secondary hover:text-ink disabled:cursor-not-allowed">
          {revealed ? <EyeOffIcon /> : <EyeIcon />}
        </button>}
      </div>
      : input}
    {shownHint && <p id={`${inputId}-hint`} className="text-xs text-ink-secondary">{shownHint}</p>}
    {error && <p id={`${inputId}-error`} role="alert" className="text-sm text-red-800">{error}</p>}
  </div>
}
