import { ApiError, apiRequest, toQuery } from './client'

/**
 * 임박 공연 한 줄. 단위는 매물이 아니라 **공연×회차**다(`PERF-LAST-001`).
 *
 * 더치 현재가(`lowestUnitPrice`)가 없는 것은 계약이다(`PERF-LAST-006`) — 조회 시각의
 * 함수라 목록에 실으면 새로고침마다 값이 바뀐다. D-day도 서버가 주지 않는다.
 */
export type LastcallItem = {
  performanceId: number
  sessionId: number
  sessionStartsAt: string
  title: string
  genre: string | null
  venueName: string | null
  posterUrl: string | null
  listingCount: number
  dutchListingCount: number
  /** `NORMAL` 매물이 없으면 `null`. 0이나 정가로 대체하지 않는다(`PERF-BROWSE-001`) */
  lowestNormalPrice: number | null
}

export type LastcallPage = { items: LastcallItem[]; nextCursor: string | null; hasNext: boolean }

export type LastcallDay = { date: string; performanceCount: number }

const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const integer = (value: unknown): value is number => Number.isSafeInteger(value)
const nullableString = (value: unknown): value is string | null => value === null || typeof value === 'string'
const nullableInteger = (value: unknown): value is number | null => value === null || integer(value)
const dateTime = (value: unknown): value is string =>
  typeof value === 'string' && Number.isFinite(Date.parse(value))
const isoDate = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value))

function invalidResponse(): never {
  throw new ApiError(0, 'INVALID_RESPONSE', '임박 공연 응답 형식을 확인할 수 없습니다.')
}

function mapItem(value: unknown): LastcallItem {
  if (!object(value)) invalidResponse()
  if (
    !integer(value.performanceId) || !integer(value.sessionId) || !dateTime(value.sessionStartsAt)
    || typeof value.title !== 'string' || !nullableString(value.genre) || !nullableString(value.venueName)
    || !nullableString(value.posterUrl)
    || !integer(value.listingCount) || value.listingCount < 1
    || !integer(value.dutchListingCount) || value.dutchListingCount < 0
    || !nullableInteger(value.lowestNormalPrice)
  ) invalidResponse()
  return value as LastcallItem
}

function parsePage(value: unknown): LastcallPage {
  if (!object(value) || !Array.isArray(value.items) || typeof value.hasNext !== 'boolean'
    || !nullableString(value.nextCursor)) invalidResponse()
  // hasNext가 참인데 커서가 없으면 더보기를 눌러도 같은 페이지가 다시 온다.
  if (value.hasNext !== (value.nextCursor !== null)) invalidResponse()
  const items = value.items.map(mapItem)
  if (new Set(items.map((item) => item.sessionId)).size !== items.length) invalidResponse()
  return { items, nextCursor: value.nextCursor, hasNext: value.hasNext }
}

function parseCalendar(value: unknown): LastcallDay[] {
  if (!object(value) || !Array.isArray(value.days)) invalidResponse()
  return value.days.map((day) => {
    if (!object(day) || !isoDate(day.date) || !integer(day.performanceCount) || day.performanceCount < 1) {
      invalidResponse()
    }
    return { date: day.date, performanceCount: day.performanceCount } as LastcallDay
  })
}

/**
 * `to`를 생략하면 상한 없이 조회한다(`PERF-LAST-003`). 홈 배너가 그렇게 쓴다 — 오늘
 * 공연이 없을 때 상한을 오늘로 주면 배너가 영원히 빈다.
 */
export async function loadLastcall(
  params: { from: string; to?: string; cursor?: string; limit?: number },
  signal?: AbortSignal,
): Promise<LastcallPage> {
  return parsePage(await apiRequest<unknown>(`/api/performances/lastcall${toQuery(params)}`, { signal }))
}

export async function loadLastcallCalendar(
  params: { from: string; to: string },
  signal?: AbortSignal,
): Promise<LastcallDay[]> {
  return parseCalendar(
    await apiRequest<unknown>(`/api/performances/lastcall/calendar${toQuery(params)}`, { signal }),
  )
}
