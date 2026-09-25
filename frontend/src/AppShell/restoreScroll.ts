/** 복원을 기다리는 최대 시간. 목록 재조회가 이보다 길면 브라우저가 잘라 준 자리까지만 간다. */
export const RESTORE_TIMEOUT_MS = 1000

/** 사용자가 직접 움직이기 시작했다는 신호. 이게 오면 복원을 그만둔다. */
const USER_INPUT_EVENTS = ['wheel', 'touchstart', 'keydown', 'pointerdown'] as const

export type ScrollEnvironment = {
  scrollTo: (top: number) => void
  /** 지금 문서가 스크롤할 수 있는 최대 위치. */
  maxScroll: () => number
  now: () => number
  requestFrame: (callback: () => void) => number
  cancelFrame: (id: number) => void
  events: Pick<EventTarget, 'addEventListener' | 'removeEventListener'>
}

function browserEnvironment(): ScrollEnvironment {
  return {
    // jsdom은 메서드만 노출하고 구현하지 않는다. 브라우저에서만 움직인다.
    scrollTo: (top) => {
      if (!navigator.userAgent.includes('jsdom')) window.scrollTo({ top, behavior: 'auto' })
    },
    maxScroll: () => document.documentElement.scrollHeight - window.innerHeight,
    now: () => performance.now(),
    requestFrame: (callback) => requestAnimationFrame(callback),
    cancelFrame: (id) => cancelAnimationFrame(id),
    events: window,
  }
}

/**
 * `top`으로 스크롤한다. **문서가 그 높이에 닿을 때까지 프레임마다 다시 본다**(S15P21B105-331).
 *
 * 목록에서 카드를 눌렀다 뒤로 오면 화면이 다시 마운트되며 재조회하는 동안 짧은 로딩 화면이
 * 먼저 그려진다. 예전처럼 한 프레임 뒤에 한 번만 스크롤하면 목표 위치가 그 짧은 문서 높이에
 * 잘려 맨 위로 갔다. 그래서 문서가 충분히 길어지거나 `RESTORE_TIMEOUT_MS`가 지날 때까지
 * 기다렸다가 한 번 옮긴다 — 기다리는 동안 반쯤 옮겨 두지 않는다. 화면이 두 번 튄다.
 *
 * 기다리는 사이 사용자가 휠·터치·키로 직접 움직이면 그만둔다. 스스로 옮긴 자리를 1초 뒤에
 * 빼앗으면 안 된다. `scroll` 이벤트로 판단하지 않는 것은 문서 높이가 바뀌어도, 여기서
 * 옮겨도 같은 이벤트가 나서 사용자의 것과 가를 수 없기 때문이다.
 *
 * 돌려주는 함수를 부르면 멈춘다(다음 화면으로 넘어갈 때).
 */
export function restoreScroll(top: number, environment: ScrollEnvironment = browserEnvironment()): () => void {
  const deadline = environment.now() + RESTORE_TIMEOUT_MS
  let frame = 0
  let stopped = false
  const stop = () => {
    if (stopped) return
    stopped = true
    environment.cancelFrame(frame)
    USER_INPUT_EVENTS.forEach((type) => environment.events.removeEventListener(type, stop))
  }
  const attempt = () => {
    if (stopped) return
    // 문서가 뷰포트보다 짧으면 최대 위치가 음수로 나온다. 그때도 맨 위(0)에는 닿아 있다.
    if (Math.max(0, environment.maxScroll()) >= top || environment.now() >= deadline) {
      environment.scrollTo(top)
      stop()
      return
    }
    frame = environment.requestFrame(attempt)
  }
  USER_INPUT_EVENTS.forEach((type) => environment.events.addEventListener(type, stop, { passive: true }))
  frame = environment.requestFrame(attempt)
  return stop
}
