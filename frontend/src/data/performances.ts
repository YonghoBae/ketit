import type { Ticket } from './mockData'
import type { PerformanceCardData } from '../features/market/PerformanceCard'

/**
 * 목업 모드의 공연 묶음.
 *
 * 실제 API에서는 공연이 `performance` 행이고 매물이 회차를 거쳐 공연에 달리지만
 * (`listing.session_id` → `performance_session.performance_id`), 목업 티켓에는 공연 축이 없어
 * 공연명으로 묶는다. 화면 구조를 확인하기 위한 프로토타입 값이며, 실제 집계는 서버가 한다
 * (`PERF-BROWSE-001`).
 */
export type MockPerformance = PerformanceCardData & { id: string; tickets: Ticket[] }

export function groupByPerformance(tickets: Ticket[]): MockPerformance[] {
  const groups = new Map<string, Ticket[]>()
  for (const ticket of tickets) {
    const existing = groups.get(ticket.title)
    if (existing) {
      existing.push(ticket)
    } else {
      groups.set(ticket.title, [ticket])
    }
  }

  return [...groups.values()].map((group) => {
    const first = group[0]
    // 최저가는 일반매물만 본다. 더치 현재가는 조회 시각의 함수라 목록에 실으면 값이 흔들린다.
    const normalPrices = group.filter((t) => !t.dutch).map((t) => t.price)
    return {
      id: first.id,
      title: first.title,
      genre: first.category,
      venueName: first.venue,
      posterUrl: first.poster,
      periodLabel: sessionRangeLabel(group),
      availableListingCount: group.length,
      lowestNormalPrice: normalPrices.length ? Math.min(...normalPrices) : null,
      dutchListingCount: group.filter((t) => t.dutch).length,
      tickets: group,
    }
  })
}

export function findMockPerformance(tickets: Ticket[], id: string): MockPerformance | null {
  return groupByPerformance(tickets).find((performance) => performance.id === id) ?? null
}

/** `8/25(월) 19:30` 같은 표기에서 날짜만 추려 첫 회차~마지막 회차로 줄인다. */
function sessionRangeLabel(group: Ticket[]): string | null {
  const dates = [...new Set(group.map((t) => t.dateLabel.split('(')[0]))].sort()
  if (dates.length === 0) return null
  return dates.length === 1 ? dates[0] : `${dates[0]} ~ ${dates[dates.length - 1]}`
}
