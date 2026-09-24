import { ApiError, apiRequest, toQuery } from './client'
import type { HomeDutchItem } from './homeDutch'

export type RecentListingItem = Omit<HomeDutchItem, 'type' | 'dutch'> & {
  type: 'NORMAL' | 'DUTCH'
  createdAt: string
  dutch: HomeDutchItem['dutch'] | null
}

export type RecentListingPage = { items: RecentListingItem[]; pricedAt: string; nextCursor: string | null; hasNext: boolean }

const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const integer = (value: unknown): value is number => Number.isSafeInteger(value)
const nullableString = (value: unknown): value is string | null => value === null || typeof value === 'string'
const nullableInteger = (value: unknown): value is number | null => value === null || integer(value)
const dateTime = (value: unknown): value is string =>
  typeof value === 'string' && Number.isFinite(Date.parse(value))

function invalidResponse(): never {
  throw new ApiError(0, 'INVALID_RESPONSE', '최신 매물 응답 형식을 확인할 수 없습니다.')
}

function mapDutch(value: unknown): RecentListingItem['dutch'] {
  if (!object(value)) invalidResponse()
  if (
    !integer(value.floorPrice) || !nullableInteger(value.nextUnitPrice) || !nullableString(value.nextDropAt)
    || (value.nextDropAt !== null && !dateTime(value.nextDropAt))
    || ((value.nextDropAt === null) !== (value.nextUnitPrice === null))
  ) invalidResponse()
  return value as RecentListingItem['dutch']
}

function mapItem(value: unknown): RecentListingItem {
  if (!object(value)) invalidResponse()
  if (
    !integer(value.listingId) || !integer(value.performanceId) || typeof value.performanceTitle !== 'string'
    || !nullableString(value.posterUrl) || !integer(value.sessionId) || !dateTime(value.sessionStartsAt)
    || (value.type !== 'NORMAL' && value.type !== 'DUTCH')
    || !['RESERVED', 'STANDING'].includes(String(value.seatType))
    || typeof value.seatGrade !== 'string' || !nullableInteger(value.floor) || !nullableString(value.zone)
    || !nullableString(value.rowNo) || !integer(value.quantity) || value.quantity < 1
    || !integer(value.faceValue) || !integer(value.currentUnitPrice) || !integer(value.discountRate)
    || value.status !== 'AVAILABLE' || !dateTime(value.createdAt)
    || (value.type === 'NORMAL' && value.dutch !== null)
    || (value.type === 'DUTCH' && value.dutch === null)
  ) invalidResponse()
  const dutch = value.type === 'DUTCH' ? mapDutch(value.dutch) : null
  return { ...value, dutch } as RecentListingItem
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

function parse(value: unknown): RecentListingPage {
  if (!object(value) || !Array.isArray(value.items) || !dateTime(value.pricedAt)) invalidResponse()
  const items = value.items.map(mapItem)
  if (new Set(items.map((item) => item.listingId)).size !== items.length) invalidResponse()
  return { items, pricedAt: value.pricedAt, ...cursorOf(value) }
}

/**
 * 로그인 상태면 `token`을 넘긴다. 서버는 토큰이 있을 때만 본인이 올린 매물을 뺀다
 * (`RecentListingController`의 viewer). 비로그인은 토큰 없이 부르고 전체를 받는다.
 */
export async function loadRecentListings(limit = 5, signal?: AbortSignal, cursor?: string, token?: string | null): Promise<RecentListingPage> {
  const response = await apiRequest<unknown>(`/api/home/recent-listings${toQuery({ limit, cursor })}`, { signal, token })
  return parse(response)
}
