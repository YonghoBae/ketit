import type { HomeDutchItem, HomeDutchPage } from '../../api/homeDutch'

export type DutchItem = HomeDutchItem
export type DutchLoader = (signal: AbortSignal) => Promise<HomeDutchPage>

export function presentation(item: DutchItem, serverNow: number) {
  if (!Number.isFinite(serverNow)) return { label: '가격 확인 필요', remaining: null, due: false }
  if (item.dutch.nextDropAt === null && item.dutch.nextUnitPrice === null) {
    return { label: '최저가 도달', remaining: null, due: false }
  }
  const next = Date.parse(item.dutch.nextDropAt ?? '')
  if (!Number.isFinite(next) || item.dutch.nextUnitPrice == null) return { label: '가격 확인 필요', remaining: null, due: false }
  const remaining = Math.max(0, Math.ceil((next - serverNow) / 1000))
  return { label: remaining ? '가격 인하 중' : '가격 확인 중', remaining, due: remaining === 0 }
}

export function countdown(seconds: number) {
  return `${Math.floor(seconds / 3600).toString().padStart(2, '0')}:${Math.floor(seconds % 3600 / 60).toString().padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}`
}
