import { useEffect, useState } from 'react'
import { catalogApi, type SearchChatResponse } from './catalog'
import type { ListingSearchItem } from './useListingSearch'

type NaturalLanguageSearchState = {
  response: SearchChatResponse | null
  items: ListingSearchItem[]
  loading: boolean
  error: Error | null
}

const initialState: NaturalLanguageSearchState = {
  response: null,
  items: [],
  loading: false,
  error: null,
}

export function useNaturalLanguageSearch(query: string, token: string | null, enabled = true) {
  const [state, setState] = useState(initialState)

  useEffect(() => {
    const normalized = query.trim()
    if (!enabled || !token || !normalized) return
    let active = true

    const load = async () => {
      setState((current) => ({ ...current, loading: true, error: null }))
      try {
        const response = await catalogApi.searchChat(token, normalized, 40)
        const performanceIds = [...new Set(response.search.items.map((item) => item.performanceId))]
        const performances = await Promise.all(performanceIds.map((id) => catalogApi.performance(id)))
        if (!active) return
        const byId = new Map(performances.map((performance) => [performance.id, performance]))
        const items = response.search.items.flatMap((item) => {
          const performance = byId.get(item.performanceId)
          return performance ? [{ ...item, performance }] : []
        })
        setState({ response, items, loading: false, error: null })
      } catch (error) {
        if (!active) return
        setState({
          response: null,
          items: [],
          loading: false,
          error: error instanceof Error ? error : new Error('검색 조건을 분석하지 못했습니다.'),
        })
      }
    }

    const timer = window.setTimeout(load, 300)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [enabled, query, token])

  if (!enabled || !token || !query.trim()) return initialState
  return state
}
