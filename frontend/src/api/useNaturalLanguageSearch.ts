import { useEffect, useState } from 'react'
import { catalogApi, type SearchChatResponse } from './catalog'
import type { ListingSearchItem } from './useListingSearch'

type NaturalLanguageSearchState = {
  query: string
  response: SearchChatResponse | null
  items: ListingSearchItem[]
  loading: boolean
  error: Error | null
}

const initialState: NaturalLanguageSearchState = {
  query: '',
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
    const controller = new AbortController()

    const load = async () => {
      setState({ ...initialState, query: normalized, loading: true })
      try {
        const response = await catalogApi.searchChat(token, normalized, 40, controller.signal)
        const performanceIds = [...new Set(response.search.items.map((item) => item.performanceId))]
        const performances = await Promise.all(performanceIds.map((id) => catalogApi.performance(id, controller.signal)))
        if (!active) return
        const byId = new Map(performances.map((performance) => [performance.id, performance]))
        const items = response.search.items.flatMap((item) => {
          const performance = byId.get(item.performanceId)
          return performance ? [{ ...item, performance }] : []
        })
        setState({ query: normalized, response, items, loading: false, error: null })
      } catch (error) {
        if (!active) return
        setState({
          query: normalized,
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
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [enabled, query, token])

  if (!enabled || !token || !query.trim()) return initialState
  if (state.query !== query.trim()) return { ...initialState, query: query.trim(), loading: true }
  return state
}
