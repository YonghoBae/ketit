import { useId } from 'react'
import PickerField from './PickerField'

export type PickerOption = { value: string; label: string; sub?: string }

/**
 * `PickerField` 껍데기 + 옵션 목록. 목록이 긴 단일 선택에 쓴다 —
 * **네이티브 `<select>`를 쓰지 않는다.**
 *
 * <p>OS 드롭다운은 플랫폼마다 생김새가 다르고(iOS는 휠, 안드로이드는 전체 화면, 데스크톱은
 * 작은 목록) 앱의 나머지와 따로 논다. 부가 정보(마스킹된 카드번호 같은)를 한 줄 더 보여줄
 * 방법도 없다.
 *
 * <p>시트·포커스·트리거는 껍데기가 이미 한다. 여기가 더하는 것은 라벨 한 줄과 옵션 목록뿐이다.
 * 고를 것이 짧고 라벨이 한 단어면 `ChoiceChips`가 낫다 — 한 번의 탭으로 끝난다.
 */
export default function OptionPicker({ label, placeholder, value, options, onPick, sheetTitle, error }: {
  label: string
  placeholder: string
  value: string
  options: PickerOption[]
  onPick: (next: string) => void
  sheetTitle: string
  /** 칸 바로 아래 그리는 오류. `TextField`의 `error`와 같은 모양이다. */
  error?: string
}) {
  const labelId = useId()
  const picked = options.find((option) => option.value === value)

  return (
    <div className="grid min-w-0 gap-1.5">
      <span id={labelId} className="text-sm font-semibold">{label}</span>
      <PickerField
        label={label} labelledBy={labelId} title={sheetTitle} placeholder={placeholder} invalid={Boolean(error)}
        text={picked && <>
          <span className="block truncate text-base text-ink">{picked.label}</span>
          {picked.sub && <span className="block truncate text-xs text-ink-secondary tabular-nums">{picked.sub}</span>}
        </>}
      >
        {(close) => (
          <ul className="grid gap-2">
            {options.map((option) => (
              <li key={option.value}>
                <button
                  type="button"
                  onClick={() => { onPick(option.value); close() }}
                  aria-current={option.value === value || undefined}
                  className={`flex min-h-14 w-full items-center justify-between gap-3 rounded-md border px-4 text-left ${option.value === value ? 'border-ink bg-soft' : 'border-line bg-surface'}`}
                >
                  <span className="min-w-0">
                    <span className="block truncate text-base font-bold text-ink">{option.label}</span>
                    {option.sub && <span className="block truncate text-xs text-ink-secondary tabular-nums">{option.sub}</span>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </PickerField>
      {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
    </div>
  )
}
