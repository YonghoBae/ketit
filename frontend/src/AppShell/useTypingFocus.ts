import { useEffect, useState } from 'react'

/** 포커스를 받으면 가상 키보드를 여는 `input` 타입이 아닌 것들. 체크박스 칩을 눌렀다고 탭이 사라지면 안 된다. */
const nonTypingInputs = new Set(['button', 'checkbox', 'color', 'file', 'hidden', 'image', 'radio', 'range', 'reset', 'submit'])

function isEditor(target: EventTarget | null) {
  if (target instanceof HTMLInputElement) return !nonTypingInputs.has(target.type)
  return (
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    (target instanceof HTMLElement && target.isContentEditable)
  )
}

/**
 * 사용자가 지금 글을 입력하고 있는지 — 포커스가 입력 칸에 있는지 — 를 돌려준다.
 *
 * <p>하단 탭·챗봇 FAB처럼 화면 아래에 고정된 크롬이 이 값을 보고 물러난다. 앱은
 * `interactive-widget=resizes-content`라 키보드가 열리면 레이아웃 뷰포트가 줄고, 고정 크롬이
 * 키보드 바로 위로 따라 올라와 412×915 기준 보이는 영역을 72px씩 더 먹었다. 키보드 높이를
 * 재지 않고 포커스로 판정하는 것은 `resizes-content`에서는 `visualViewport`가 키보드를
 * 알려 주지 않기 때문이다.
 */
export default function useTypingFocus() {
  const [typing, setTyping] = useState(() => isEditor(typeof document === 'undefined' ? null : document.activeElement))

  useEffect(() => {
    const onFocusIn = (event: FocusEvent) => setTyping(isEditor(event.target))
    const onFocusOut = () => setTyping(false)
    document.addEventListener('focusin', onFocusIn)
    document.addEventListener('focusout', onFocusOut)
    return () => {
      document.removeEventListener('focusin', onFocusIn)
      document.removeEventListener('focusout', onFocusOut)
    }
  }, [])

  return typing
}
