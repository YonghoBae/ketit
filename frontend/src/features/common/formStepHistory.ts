import type { Location } from 'react-router'

/*
 * 단계형 폼의 단계를 history 한 칸씩으로 남긴다(판매 등록, S15P21B105-360).
 *
 * 단계를 옮길 때마다 **같은 주소**로 라우터 이동을 하나 쌓고, 그 항목의 라우터 state에
 * 단계 번호를 적는다. 그래서 뒤로 제스처는 라우터의 평범한 POP이 되고, 폼은 location
 * state를 읽어 이전 단계를 그린다. 주소를 `?step=`으로 바꾸지 않은 이유: 링크로 3단계에
 * 바로 들어오면 앞 단계 입력이 없어 그릴 것이 없다.
 *
 * - `depth` — 이 항목이 폼의 첫 항목(단계 표식이 없는 항목) 위로 몇 칸째인가. 시트를 닫을
 *   때 이만큼 더 되감아야 폼에 들어오기 전 화면으로 돌아간다(`SheetScreen`).
 * - `fromStart` — 폼의 첫 항목이 앱의 첫 진입(`key === 'default'`)이었는가. 그러면 되감을
 *   곳이 없으므로 닫기는 홈으로 보낸다.
 */
const stepKey = 'formStep'
type FormStep = { step: number; depth: number; fromStart: boolean }

function objectState(state: unknown): Record<string, unknown> {
  return state && typeof state === 'object' ? state as Record<string, unknown> : {}
}

export function formStepOf(state: unknown): FormStep | undefined {
  const value = objectState(state)[stepKey]
  return value && typeof value === 'object' ? value as FormStep : undefined
}

/** 지금 항목 위에 `step`을 쌓을 때 줄 라우터 state. 원래 state의 다른 값은 그대로 둔다. */
export function nextFormStepState(location: Location, step: number) {
  const current = formStepOf(location.state)
  return {
    ...objectState(location.state),
    [stepKey]: { step, depth: (current?.depth ?? 0) + 1, fromStart: current ? current.fromStart : location.key === 'default' },
  }
}

/** 폼에 들어오기 전 화면으로 가는 delta. 되감을 곳이 없으면 `null`. */
export function leaveFormDelta(location: Location): number | null {
  const current = formStepOf(location.state)
  if (current ? current.fromStart : location.key === 'default') return null
  return -((current?.depth ?? 0) + 1)
}

/**
 * 같은 화면 안에서 단계만 오가는 이동인가. `UnsavedChangesGuard`는 이것을 막지 않는다 —
 * 막으면 `다음`·`이전`·뒤로 제스처마다 "삭제할까요?"가 뜬다.
 */
export function isFormStepMove(current: Location, next: Location) {
  return current.pathname === next.pathname && current.search === next.search
    && (formStepOf(current.state) !== undefined || formStepOf(next.state) !== undefined)
}
