/**
 * 최근 본 목록이 바뀌었다는 신호 — 조회 기록(`PERF-VIEW-001`)이 서버에 남았거나, 회원이 목록에서
 * 공연을 지웠다(`PERF-VIEW-008`). 우하단 최근 본 버튼(`FloatingButtons`)이 가장 최근 본 공연을
 * 다시 받는 계기다 — 화면을 옮길 때마다 받지 않고 목록이 바뀐 때만 받는다.
 */
const listeners = new Set<() => void>()

export function onPerformanceViewed(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export function notifyPerformanceViewed() {
  for (const listener of listeners) listener()
}
