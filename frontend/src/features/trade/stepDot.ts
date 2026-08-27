/**
 * 두 타임라인이 같은 점 표기를 쓴다. `skipped`(해당 없음)는 대기와 구분되게
 * 속을 비운 점으로 그린다 — 완료된 단계 위의 회색 점이 「아직 안 됐다」로
 * 읽히지 않게 하려는 것이다.
 */
export function stepDot({ done, skipped }: { done: boolean; skipped: boolean }) {
  const base = 'mt-1 h-2.5 w-2.5 shrink-0 rounded-pill'
  if (done) return `${base} bg-green`
  if (skipped) return `${base} border-2 border-line bg-surface`
  return `${base} bg-line`
}
