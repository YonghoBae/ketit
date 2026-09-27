import { ApiError, apiRequest, toQuery } from './client'

export type HomeDutchItem = {
  listingId: number
  performanceId: number
  performanceTitle: string
  posterUrl: string | null
  sessionId: number
  sessionStartsAt: string
  type: 'DUTCH'
  seatType: 'RESERVED' | 'STANDING'
  seatGrade: string
  floor: number | null
  zone: string | null
  rowNo: string | null
  quantity: number
  faceValue: number
  currentUnitPrice: number
  discountRate: number
  status: 'AVAILABLE'
  dutch: {
    floorPrice: number
    nextUnitPrice: number | null
    nextDropAt: string | null
  }
}

export type HomeDutchPage = { items: HomeDutchItem[]; pricedAt: string; nextCursor: string | null; hasNext: boolean }

const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const integer = (value: unknown): value is number => Number.isSafeInteger(value)
const nullableString = (value: unknown): value is string | null => value === null || typeof value === 'string'
const nullableInteger = (value: unknown): value is number | null => value === null || integer(value)
const dateTime = (value: unknown): value is string =>
  typeof value === 'string' && Number.isFinite(Date.parse(value))

function invalidResponse(): never {
  throw new ApiError(0, 'INVALID_RESPONSE', '홈 티켓 응답 형식을 확인할 수 없습니다.')
}

function mapItem(value: unknown): HomeDutchItem {
  if (!object(value) || !object(value.dutch)) invalidResponse()
  const dutch = value.dutch
  if (
    !integer(value.listingId) || !integer(value.performanceId) || typeof value.performanceTitle !== 'string'
    || !nullableString(value.posterUrl) || !integer(value.sessionId) || !dateTime(value.sessionStartsAt)
    || value.type !== 'DUTCH' || !['RESERVED', 'STANDING'].includes(String(value.seatType))
    || typeof value.seatGrade !== 'string' || !nullableInteger(value.floor) || !nullableString(value.zone)
    || !nullableString(value.rowNo) || !integer(value.quantity) || value.quantity < 1
    || !integer(value.faceValue) || !integer(value.currentUnitPrice) || !integer(value.discountRate)
    || value.status !== 'AVAILABLE' || !integer(dutch.floorPrice)
    || !nullableInteger(dutch.nextUnitPrice) || !nullableString(dutch.nextDropAt)
    || (dutch.nextDropAt !== null && !dateTime(dutch.nextDropAt))
    || ((dutch.nextDropAt === null) !== (dutch.nextUnitPrice === null))
  ) invalidResponse()
  return value as HomeDutchItem
}


/**
 * 커서 두 값을 읽는다. **없으면 "다음 없음"으로 읽는다** — 백엔드가 이 필드를 싣기 전에도
 * 홈 구획이 깨지지 않아야 한다(프론트와 백엔드가 따로 배포된다). 대신 **둘 다 있으면 서로
 * 맞는지 검사한다**: `hasNext`와 `nextCursor !== null`이 어긋나면 화면이 같은 페이지를
 * 무한히 다시 받는다.
 */
function cursorOf(value: Record<string, unknown>): { nextCursor: string | null; hasNext: boolean } {
  const raw = value.nextCursor
  if (raw === undefined && value.hasNext === undefined) return { nextCursor: null, hasNext: false }
  const nextCursor = raw === undefined ? null : raw
  if (!nullableString(nextCursor) || typeof value.hasNext !== 'boolean') invalidResponse()
  if (value.hasNext !== (nextCursor !== null)) invalidResponse()
  return { nextCursor, hasNext: value.hasNext }
}

export function mapHomeDutchPage(value: unknown): HomeDutchPage {
  if (!object(value) || !Array.isArray(value.items) || !dateTime(value.pricedAt)) invalidResponse()
  const items = value.items.map(mapItem)
  if (new Set(items.map((item) => item.listingId)).size !== items.length) invalidResponse()
  return { items, pricedAt: value.pricedAt, ...cursorOf(value) }
}

export const homeDutchApi = {
  /** 로그인 상태면 `token`을 넘긴다. 서버는 토큰이 있을 때만 본인이 올린 매물을 뺀다(`LIST-HOME-003`). */
  list: async (signal: AbortSignal, limit?: number, cursor?: string, token?: string | null) => {
    const response = await apiRequest<unknown>(`/api/home/dutch-listings${toQuery({ limit, cursor })}`, { signal, token })
    return mapHomeDutchPage(response)
  },
}
