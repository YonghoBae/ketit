import { useEffect, useState } from 'react'
import { catalogApi, type SearchClearedSelection, type SearchFilters } from './catalog'
import type { ListingSummary, PerformanceDetail } from './types'

export type ListingSearchItem = ListingSummary & { performance: PerformanceDetail }

type ListingSearchState = {
  items: ListingSearchItem[]
  loading: boolean
  error: Error | null
  clearedSelections: SearchClearedSelection[]
  retry: () => void
}

/**
 * 첫 프레임부터 `loading`이다. `false`로 두면 조회가 시작되기 전에 "조건에 맞는 매물이
 * 없어요"가 한 번 번쩍인다 — 아직 아무것도 물어보지 않았는데 없다고 말하는 셈이다.
 * 조회를 하지 않는 경우(`enabled === false`)에는 아래에서 `false`로 되돌린다.
 */
const initialState: Omit<ListingSearchState, 'retry'> = { items: [], loading: true, error: null, clearedSelections: [] }

export function useListingSearch(filters: SearchFilters, enabled = true): ListingSearchState {
  const [state, setState] = useState(initialState)
  const [revision, setRevision] = useState(0)
  const serializedFilters = JSON.stringify(filters)

  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    let active = true
    const load = async () => {
      setState((current) => ({ ...current, loading: true, error: null }))
      try {
        const result = await catalogApi.search(JSON.parse(serializedFilters) as SearchFilters, controller.signal)
        const performanceIds = [...new Set(result.items.map((item) => item.performanceId))]
        const performances = await Promise.all(
          performanceIds.map((id) => catalogApi.performance(id, controller.signal)),
        )
        if (!active || controller.signal.aborted) return
        const byId = new Map(performances.map((performance) => [performance.id, performance]))
        const items = result.items.flatMap((item) => {
          const performance = byId.get(item.performanceId)
          return performance ? [{ ...item, performance }] : []
        })
        setState({ items, loading: false, error: null, clearedSelections: result.clearedSelections })
      } catch (error) {
        if (!active || controller.signal.aborted) return
        setState({
          items: [],
          loading: false,
          error: error instanceof Error ? error : new Error('매물 정보를 불러오지 못했습니다.'),
          clearedSelections: [],
        })
      }
    }

    const timer = window.setTimeout(load, 250)
    return () => {
      active = false
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [enabled, revision, serializedFilters])

  // 조회를 하지 않는 경우에는 로딩도 아니다. 초기값은 `loading: true`이므로 그대로 내보내면
  // 목업 모드처럼 이 훅을 끄는 화면이 계속 불러오는 중으로 보인다.
  return {
    ...(enabled ? state : { ...initialState, loading: false }),
    retry: () => setRevision((value) => value + 1),
  }
}
