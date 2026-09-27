import type { ListingSearchItem } from '../../api/useListingSearch'

export type PerformanceGroup = { performanceId: number; items: ListingSearchItem[] }

/** 펼치기 전 묶음마다 보여 주는 매물 수. */
export const GROUP_PREVIEW = 3

/**
 * 받은 매물을 공연별로 묶는다. **다시 정렬하지 않는다** — 묶음 순서는 그 공연 매물이 처음
 * 나온 순서이고, 묶음 안 순서도 서버 순서다. 서버가 낮은가격순(`SRCH-FLT-002`·`SRCH-FLT-003`)으로
 * 주므로 첫 등장 순이 곧 공연별 최저가 순이고, 묶음의 첫 매물이 그 공연의 최저가 매물이다.
 * `더 보기`로 이어 받은 매물도 같은 함수를 지나므로 기존 묶음에 붙고 새 공연은 뒤에 선다.
 */
export function groupByPerformance(items: ListingSearchItem[]): PerformanceGroup[] {
  const groups = new Map<number, PerformanceGroup>()
  for (const item of items) {
    const group = groups.get(item.performanceId)
    if (group) group.items.push(item)
    else groups.set(item.performanceId, { performanceId: item.performanceId, items: [item] })
  }
  return [...groups.values()]
}
