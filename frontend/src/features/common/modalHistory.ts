/*
 * `Modal`의 뒤로 제스처 = 닫기. 열린 모달마다 history에 표식 항목을 하나 쌓고, 그 항목에서 뒤로
 * 나오는 `popstate`를 라우터보다 먼저 받아 맨 위 모달만 닫는다.
 *
 * - 표식은 지금의 `history.state`(react-router의 `usr`·`key`·`idx`)를 그대로 복사하고
 *   `idx`만 하나 올린다. 주소도 바꾸지 않는다. 라우터가 이 항목을 보게 되더라도(모달 안
 *   링크로 이동한 뒤 되돌아올 때) 같은 화면의 한 칸 뒤 항목으로 읽힌다. `idx`를 그대로 두면
 *   라우터가 delta 0을 계산하고, blocker가 걸린 화면에서는 `history.go(0)` — 새로고침 — 을
 *   부른다(react-router `router.js`의 blocker 분기).
 * - 표식을 벗어나는 `popstate`는 `stopImmediatePropagation`으로 라우터에 넘기지 않는다.
 *   주소가 그대로라 라우터가 할 일이 없고, 넘기면 blocker와 `ScrollRestoration`이 이 가짜
 *   이동에 반응한다. **라우터보다 먼저 받는 것은 등록 순서로 보장한다** — `main.tsx`가
 *   라우터를 만들기 전에 `installModalHistory()`를 부른다. `window`가 대상인 이벤트는
 *   capture 여부와 관계없이 등록 순서대로 불리므로(Chrome 152 실측) capture만으로는 먼저
 *   받지 못한다. 첫 모달이 열릴 때 등록하던 때는 라우터가 먼저 받아, 표식을 모르는 라우터가
 *   되감기를 delta 0으로 읽고 이탈 확인이 걸린 폼에서 `history.go(0)` — 새로고침 확인창 —
 *   을 불렀다(S15P21B105-379).
 * - 닫기 버튼·배경·Esc로 닫으면 쌓은 항목을 `history.back()`으로 되감는다. 단 지금 항목이
 *   내 표식일 때만이다 — 모달 안 링크로 라우트가 바뀌었으면 되감기가 그 이동을 취소해 버린다.
 */
const markerKey = 'ketitModal'
export type HistoryEntry = { id: number; wanted: boolean; pushed: boolean; close: () => void }
const stack: HistoryEntry[] = []
let pendingBacks = 0
let nextId = 0
let listening = false

function markerOf(state: unknown) {
  return state && typeof state === 'object' ? (state as Record<string, unknown>)[markerKey] : undefined
}

function pushMarker(entry: HistoryEntry) {
  const current: unknown = window.history.state
  const base = current && typeof current === 'object' ? current as Record<string, unknown> : {}
  const idx = typeof base.idx === 'number' ? base.idx + 1 : base.idx
  window.history.pushState({ ...base, idx, [markerKey]: entry.id }, '')
  entry.pushed = true
}

function onPopState(event: PopStateEvent) {
  if (pendingBacks > 0) {
    // 우리가 부른 `history.back()`이 돌아온 것이다.
    pendingBacks -= 1
    event.stopImmediatePropagation()
    // 되감기가 끝나기 전에 새로 열린 모달은 표식을 여기서 쌓는다. 되감기가 진행 중일 때
    // `pushState`를 부르면 되감기가 새 표식을 지워 버린다.
    if (pendingBacks === 0) for (const entry of stack) if (!entry.pushed) pushMarker(entry)
    return
  }
  const top = stack.at(-1)
  if (!top?.pushed) return
  // 맨 위 표식에서 바로 아래 항목(아래 모달의 표식, 없으면 화면 자체)으로 나온 경우만 닫는다.
  // 그 밖의 이동(모달 안에서 라우트가 바뀐 뒤의 뒤로 등)은 라우터 몫이다.
  if (markerOf(event.state) !== stack.at(-2)?.id) return
  event.stopImmediatePropagation()
  stack.pop()
  top.pushed = false
  top.close()
  // 진행 중이라 `onClose`가 무시된 모달(결제 중 등)은 열린 채로 남는다. 방금 빠진 표식을
  // 다시 쌓아 다음 뒤로도 이 모달이 받게 한다.
  if (top.wanted) {
    stack.push(top)
    pushMarker(top)
  }
}

/**
 * 모달의 `popstate` 처리기를 등록한다. 여러 번 불러도 한 번만 등록한다. **라우터를 만들기
 * 전에** 불러야 라우터보다 먼저 받는다(`main.tsx`). 모달이 열릴 때도 부르지만 그건 테스트처럼
 * 라우터 없이 모달만 그리는 경우를 위한 것이다.
 */
export function installModalHistory() {
  if (listening) return
  window.addEventListener('popstate', onPopState, { capture: true })
  listening = true
}

export function acquire(entry: HistoryEntry) {
  installModalHistory()
  stack.push(entry)
  if (pendingBacks === 0) pushMarker(entry)
}

export function release(entry: HistoryEntry) {
  const at = stack.indexOf(entry)
  if (at < 0) return
  stack.splice(at, 1)
  if (!entry.pushed) return
  entry.pushed = false
  // 아래 모달이 먼저 닫히면 그 표식은 위 표식 밑에 묻혀 있어 되감을 수 없다. 그대로 둔다.
  if (at !== stack.length) return
  // 되감기가 진행 중이면 `history.state`가 아직 옛 값이다. 그때는 우리 스택을 믿는다.
  if (pendingBacks === 0 && markerOf(window.history.state) !== entry.id) return
  pendingBacks += 1
  window.history.back()
}

export function nextHistoryEntryId() {
  return ++nextId
}

/** 부른 `history.back()`의 `popstate`가 아직 오지 않았는지. 테스트가 되감기를 다음 테스트로 흘리지 않게 기다리는 데 쓴다. */
export function hasPendingBack() {
  return pendingBacks > 0
}
