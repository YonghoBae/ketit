import { apiRequest, toQuery, type Page } from './client'
import type { ListingSummary, PerformanceDetail, PerformanceSession, PerformanceSummary } from './types'

export type SearchFilters = {
  dateFrom?: string; dateTo?: string; time?: 'MORNING' | 'AFTERNOON' | 'EVENING'
  seatTypes?: string[]; seatGrades?: string[]; floors?: number[]; zones?: string[]
  maxFrontNumber?: number; quantity?: number; adjacentOnly?: boolean; keyword?: string
  deliveryMethods?: string[]; sort?: 'PRICE_ASC'; cursor?: string; limit?: number
}

export type SearchChip = {
  filter: keyof Omit<SearchFilters, 'cursor' | 'limit'>
  value: string | number | boolean | string[] | number[]
  label: string
  source: string
}

export type SearchInterpretation = {
  chips: SearchChip[]
  filters: {
    dateFrom: string | null; dateTo: string | null; time: SearchFilters['time'] | null
    seatTypes: string[]; seatGrades: string[]; floors: number[]; zones: string[]
    maxFrontNumber: number | null; quantity: number | null; adjacentOnly: boolean | null
    keyword: string | null; deliveryMethods: string[]; sort: SearchFilters['sort'] | null
  }
}

export type SearchIssue = { expression?: string; filter?: string; value?: string; reason: string }
export type SearchClearedSelection = { filter: string; value: unknown; reason: 'OPTION_DISAPPEARED' }

export type SearchChatResponse = {
  interpretation: SearchInterpretation
  unsupportedExpressions: SearchIssue[]
  unresolvedValues: SearchIssue[]
  fallback: { reason: string; notice: string } | null
  search: Page<ListingSummary> & { clearedSelections: SearchClearedSelection[] }
}

export const catalogApi = {
  performances: (params: { q?: string; startsFrom?: string; startsTo?: string; cursor?: string; limit?: number } = {}) =>
    apiRequest<Page<PerformanceSummary>>(`/api/performances${toQuery(params)}`),
  performance: (id: number) => apiRequest<PerformanceDetail>(`/api/performances/${id}`),
  seatGrades: (id: number) => apiRequest<{ performanceId: number; seatGradeParsed: boolean; faceValueInputRequired: boolean; grades: { name: string; faceValue: number }[] }>(`/api/performances/${id}/seat-grades`),
  sessions: (id: number, cursor?: string) => apiRequest<Page<PerformanceSession>>(`/api/performances/${id}/sessions${toQuery({ upcomingOnly: true, limit: 100, cursor })}`),
  search: (filters: SearchFilters = {}) => apiRequest<Page<ListingSummary> & { clearedSelections: SearchClearedSelection[] }>(`/api/search/listings${toQuery(filters)}`),
  filterOptions: (filters: Omit<SearchFilters, 'sort' | 'cursor' | 'limit'> = {}) =>
    apiRequest<Record<string, unknown>>(`/api/search/filter-options${toQuery(filters)}`),
  searchChat: (token: string, query: string, limit = 20) =>
    apiRequest<SearchChatResponse>('/api/search/chat', { method: 'POST', token, body: { query, limit } }),
}
