import { useId, useState } from 'react'
import type { ReactNode } from 'react'
import Modal from './Modal'
import { ChevronLeftIcon } from '../../AppShell/icons'

/** 시트 트리거 칸. `sellControls`의 `fieldClass`와 같은 모양이다 — 저기서 가져오면 common이 sell에 매인다. */
const triggerClass = 'min-h-12 w-full min-w-0 rounded-md border border-line bg-surface px-3 text-base text-ink tabular-nums disabled:bg-soft'

/**
 * 시트로 고르는 칸의 **껍데기**. 트리거는 앱이 그린 버튼이고 고르는 화면은 바텀시트다.
 * 시트 안에 무엇을 그릴지는 `children`이 정한다 — 달력·시분 격자·등급 타일·옵션 목록이
 * 전부 같은 껍데기를 쓴다. 목록을 그려 주는 얇은 껍질이 따로 필요하면 `OptionPicker`.
 *
 * <p>네이티브 `date`·`time`·`select`은 iOS에서 휠, 안드로이드에서 다이얼로그, 데스크톱에서
 * 로케일에 따라 `mm/dd/yyyy`와 AM/PM으로 뜬다. Firefox는 날짜 피커가 아예 없다. 같은 앱이
 * 기기마다 다른 앱처럼 보였다. 시트는 어디서나 같은 화면이고, 항목 개수와 이름 길이도
 * 시트가 스크롤로 흡수한다.
 *
 * <p>`labelledBy` — 화면에 라벨을 따로 그리는 호출부는 그 라벨의 `id`를 준다. 그러면 라벨과
 * 버튼 글자를 함께 읽어 '자동결제 카드 신한 자동결제'가 된다. `aria-label`만 걸면 버튼의
 * 글자를 덮어써 고른 값이 읽히지 않는다(걷어낸 select는 읽어 줬다).
 */
export default function PickerField({ label, labelledBy, text, placeholder, title, invalid, disabled, children }: {
  label: string
  labelledBy?: string
  /** 트리거에 보이는 현재값. 두 줄이 필요한 자리(카드 별칭 + 마스킹 번호)를 위해 노드도 받는다. */
  text: ReactNode
  placeholder: string
  title?: string
  invalid?: boolean
  disabled?: boolean
  children: (close: () => void) => ReactNode
}) {
  const [open, setOpen] = useState(false)
  const triggerId = useId()
  return (
    <>
      <button type="button" id={triggerId}
        aria-label={labelledBy ? undefined : label}
        aria-labelledby={labelledBy ? `${labelledBy} ${triggerId}` : undefined}
        aria-invalid={invalid ? true : undefined} aria-haspopup="dialog" aria-expanded={open} disabled={disabled}
        className={`${triggerClass} flex items-center justify-between gap-2 text-left`} onClick={() => setOpen(true)}>
        <span className={`min-w-0 break-words py-2 [overflow-wrap:anywhere] ${text ? 'text-ink' : 'text-ink-secondary'}`}>{text || placeholder}</span>
        <ChevronLeftIcon className="size-4 shrink-0 -rotate-90 text-ink-secondary" aria-hidden="true" />
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title={title ?? label} placement="bottom">{children(() => setOpen(false))}</Modal>
    </>
  )
}
