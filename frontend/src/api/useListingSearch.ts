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

const initialState: Omit<ListingSearchState, 'retry'> = { items: [], loading: false, error: null, clearedSelections: [] }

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

  return { ...(enabled ? state : initialState), retry: () => setRevision((value) => value + 1) }
}
