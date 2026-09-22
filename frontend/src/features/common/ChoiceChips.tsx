import { CheckIcon } from '../../AppShell/icons'

export const chipClass = (on: boolean) =>
  `inline-flex min-h-11 items-center gap-1 rounded-pill border px-4 text-sm font-bold transition-colors disabled:opacity-50 ${on ? 'border-ink bg-ink text-white' : 'border-line bg-surface text-ink active:bg-soft'}`

/**
 * 짧은 선택지를 한 번의 탭으로 고르는 칩. 단일이면 `radiogroup`, `multiple`이면 `group`에
 * 체크 표시다. 선택지가 길거나 부가 정보가 붙으면 `OptionPicker`로 시트에 접는다.
 *
 * <p>`label` — 칩 무리 위에 제목을 따로 그리지 않는 자리에서 무리 전체의 이름이 된다.
 */
export default function ChoiceChips<T extends string>({ options, value, onToggle, label, multiple = false }: { options: ReadonlyArray<readonly [T, string]>; value: T | T[]; onToggle: (next: T) => void; label?: string; multiple?: boolean }) {
  const on = (option: T) => (Array.isArray(value) ? value.includes(option) : value === option)
  return (
    <div className="flex flex-wrap gap-2" role={multiple ? 'group' : 'radiogroup'} aria-label={label}>
      {options.map(([option, text]) => (
        <button key={option} type="button" role={multiple ? undefined : 'radio'} aria-pressed={multiple ? on(option) : undefined} aria-checked={multiple ? undefined : on(option)} className={chipClass(on(option))} onClick={() => onToggle(option)}>
          {multiple && on(option) && <CheckIcon className="size-4" />}{text}
        </button>
      ))}
    </div>
  )
}
