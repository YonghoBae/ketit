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

export type HomeDutchPage = { items: HomeDutchItem[]; pricedAt: string }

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

export function mapHomeDutchPage(value: unknown): HomeDutchPage {
  if (!object(value) || !Array.isArray(value.items) || !dateTime(value.pricedAt)) invalidResponse()
  const items = value.items.map(mapItem)
  if (new Set(items.map((item) => item.listingId)).size !== items.length) invalidResponse()
  return { items, pricedAt: value.pricedAt }
}

export const homeDutchApi = {
  list: async (signal: AbortSignal, limit?: number) => {
    const response = await apiRequest<unknown>(`/api/home/dutch-listings${toQuery({ limit })}`, { signal })
    return mapHomeDutchPage(response)
  },
}

export const loadHomeDutch = (signal: AbortSignal) => homeDutchApi.list(signal)
