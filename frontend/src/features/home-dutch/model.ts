import type { HomeDutchItem, HomeDutchPage } from '../../api/homeDutch'

export type DutchItem = HomeDutchItem
export type DutchLoader = (signal: AbortSignal) => Promise<HomeDutchPage>

/**
 * 항목 전체가 아니라 더치 조건만 받는다 — 홈 구획과 판매 관리가 같은 판정을 쓰기 때문이다.
 * 두 화면의 항목 타입은 다르지만 여기서 보는 두 값은 같다.
 */
export function presentation(dutch: { nextDropAt?: string | null; nextUnitPrice?: number | null }, serverNow: number) {
  if (!Number.isFinite(serverNow)) return { label: '가격 확인 필요', remaining: null, due: false }
  if (dutch.nextDropAt == null && dutch.nextUnitPrice == null) {
    return { label: '최저가 도달', remaining: null, due: false }
  }
  const next = Date.parse(dutch.nextDropAt ?? '')
  if (!Number.isFinite(next) || dutch.nextUnitPrice == null) return { label: '가격 확인 필요', remaining: null, due: false }
  const remaining = Math.max(0, Math.ceil((next - serverNow) / 1000))
  return { label: remaining ? '' : '가격 확인 중', remaining, due: remaining === 0 }
}

export function countdown(seconds: number) {
  return `${Math.floor(seconds / 3600).toString().padStart(2, '0')}:${Math.floor(seconds % 3600 / 60).toString().padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}`
}

/** 서버가 더 내려갈 곳이 없다고 말한 매물. 다음 가격과 다음 시각이 둘 다 비면 그 뜻이다. */
export function atFloor(dutch: { nextDropAt?: string | null; nextUnitPrice?: number | null }) {
  return dutch.nextDropAt == null && dutch.nextUnitPrice == null
}
