import { catalogApi } from './catalog'
import type { ListingSummary } from './types'
import type { ListingSearchItem } from './useListingSearch'

/** 검색은 가격순이므로 모든 페이지를 비교해야 가장 가까운 공연을 찾을 수 있다. */
export async function loadLastcallHero(signal: AbortSignal, now = Date.now()): Promise<ListingSearchItem[]> {
  const dateFrom = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date(now))
  const grouped = new Map<number, { startsAt: number; items: ListingSummary[] }>()
  const seenCursors = new Set<string>()
  const seenListings = new Set<number>()
  let cursor: string | undefined
  do {
    const page = await catalogApi.search({ dateFrom, limit: 100, cursor }, signal)
    signal.throwIfAborted()
    for (const item of page.items) {
      const startsAt = Date.parse(item.sessionStartsAt)
      if (!Number.isFinite(startsAt) || startsAt <= now || seenListings.has(item.listingId)) continue
      seenListings.add(item.listingId)
      const group = grouped.get(item.performanceId)
      if (!group || startsAt < group.startsAt) {
        grouped.set(item.performanceId, { startsAt, items: [item] })
      } else if (startsAt === group.startsAt) {
        group.items.push(item)
      }
    }
    if (!page.hasNext) break
    if (!page.nextCursor || seenCursors.has(page.nextCursor)) {
      throw new Error('임박 공연의 다음 목록을 불러오지 못했어요.')
    }
    cursor = page.nextCursor
    seenCursors.add(cursor)
  } while (cursor)

  const nearest = [...grouped.entries()]
    .sort(([idA, a], [idB, b]) => a.startsAt - b.startsAt || idA - idB)
    .slice(0, 5)
  const results = await Promise.all(nearest.map(async ([id, group]) => {
    const performance = await catalogApi.performance(id, signal)
    return group.items.map((item) => ({ ...item, performance }))
  }))
  return results.flat()
}
