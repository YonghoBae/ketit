import { ApiError, apiRequest, toQuery } from './client'
import type { HomeDutchItem } from './homeDutch'

export type RecentListingItem = Omit<HomeDutchItem, 'type' | 'dutch'> & {
  type: 'NORMAL' | 'DUTCH'
  createdAt: string
  dutch: HomeDutchItem['dutch'] | null
}

export type RecentListingPage = { items: RecentListingItem[]; pricedAt: string }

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

function parse(value: unknown): RecentListingPage {
  if (!object(value) || !Array.isArray(value.items) || !dateTime(value.pricedAt)) invalidResponse()
  const items = value.items.map(mapItem)
  if (new Set(items.map((item) => item.listingId)).size !== items.length) invalidResponse()
  return { items, pricedAt: value.pricedAt }
}

export async function loadRecentListings(limit = 5, signal?: AbortSignal): Promise<RecentListingPage> {
  const response = await apiRequest<unknown>(`/api/home/recent-listings${toQuery({ limit })}`, { signal })
  return parse(response)
}
