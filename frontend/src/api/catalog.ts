import { apiRequest, toQuery, type Page } from './client'
import type { ListingSummary, PerformanceDetail, PerformanceListItem, PerformanceSession } from './types'

export type SearchFilters = {
  dateFrom?: string; dateTo?: string; time?: 'MORNING' | 'AFTERNOON' | 'EVENING'
  seatTypes?: string[]; seatGrades?: string[]; floors?: number[]; zones?: string[]
  maxFrontNumber?: number; quantity?: number; adjacentOnly?: boolean; keyword?: string
  deliveryMethods?: string[]; genres?: string[]; sort?: 'PRICE_ASC'; cursor?: string; limit?: number
}

/** 인기 목록. `windowHours`를 서버가 주므로 화면이 창 길이를 숫자로 박지 않는다. */
export type PopularPerformances = {
  items: {
    performanceId: number
    title: string
    genre: string | null
    venueName: string
    posterUrl: string | null
    viewCount: number
    listingCount: number
    lowestUnitPrice: number
  }[]
  windowHours: number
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
    keyword: string | null; deliveryMethods: string[]; genres: string[]
    sort: SearchFilters['sort'] | null
  }
}

export type SearchIssue = { expression?: string; filter?: string; value?: string; reason: string }
export type SearchClearedSelection = { filter: string; value: unknown; reason: 'OPTION_DISAPPEARED' }

/** 좁히기 제안 하나. 값이 두 종류 이상인 항목만 온다(SRCH-BOT-021). */
export type SearchRefinement = {
  filter: SearchChip['filter']
  value: string | number | boolean | string[] | number[]
  label: string
  count: number
}

export type SearchChatResponse = {
  interpretation: SearchInterpretation
  unsupportedExpressions: SearchIssue[]
  unresolvedValues: SearchIssue[]
  fallback: { reason: string; notice: string } | null
  search: Page<ListingSummary> & { clearedSelections: SearchClearedSelection[] }
  /** 조건에 맞는 전체 건수. `search.items`는 요청한 개수만큼만 담긴다(SRCH-BOT-020). */
  totalCount: number
  refinements: SearchRefinement[]
}

export type PerformanceSyncFailureReason = 'REQUIRED_FIELD_MISSING' | 'MALFORMED_RESPONSE' | 'KOPIS_CALL_FAILED' | 'PERSIST_FAILED'
export type PerformanceSyncRun = {
  id: number; startedAt: string; finishedAt: string | null
  attemptedCount: number; createdCount: number; updatedCount: number; skippedCount: number
  budgetExhausted: boolean
  failures: { kopisId: string; reason: PerformanceSyncFailureReason }[]
}

export const catalogApi = {
  performances: (params: { q?: string; genre?: string; startsFrom?: string; startsTo?: string; hasAvailableListings?: boolean; cursor?: string; limit?: number } = {}) =>
    apiRequest<Page<PerformanceListItem>>(`/api/performances${toQuery(params)}`),
  // PERF-BROWSE-002. 공연은 검색 필터가 아니라 진입점이라 경로에 들어간다 — /api/search/listings에
  // performanceId를 붙이는 경로는 없다(SRCH-FLT-001의 필터 집합은 닫혀 있다).
  performanceListings: (id: number, params: { sessionId?: number; cursor?: string; limit?: number } = {}, signal?: AbortSignal) =>
    apiRequest<Page<ListingSummary>>(`/api/performances/${id}/listings${toQuery(params)}`, { signal }),
  performance: (id: number, signal?: AbortSignal) => apiRequest<PerformanceDetail>(`/api/performances/${id}`, { signal }),
  seatGrades: (id: number) => apiRequest<{ performanceId: number; seatGradeParsed: boolean; faceValueInputRequired: boolean; grades: { name: string; faceValue: number }[] }>(`/api/performances/${id}/seat-grades`),
  sessions: (id: number, cursor?: string) => apiRequest<Page<PerformanceSession>>(`/api/performances/${id}/sessions${toQuery({ upcomingOnly: true, limit: 100, cursor })}`),
  /** 최근 24시간 조회가 많은 공연(`PERF-VIEW-002`). 공개 읽기다. */
  popularPerformances: (limit = 5, signal?: AbortSignal) =>
    apiRequest<PopularPerformances>(`/api/performances/popular${toQuery({ limit })}`, { signal }),
  /** 공연 상세를 열었다는 기록(`PERF-VIEW-001`). 같은 회원·공연은 서버가 한 시간에 한 번만 센다. */
  recordPerformanceView: (token: string, id: number) =>
    apiRequest<void>(`/api/performances/${id}/views`, { method: 'POST', token }),
  search: (filters: SearchFilters = {}, signal?: AbortSignal) => apiRequest<Page<ListingSummary> & { clearedSelections: SearchClearedSelection[] }>(`/api/search/listings${toQuery(filters)}`, { signal }),
  filterOptions: (filters: Omit<SearchFilters, 'sort' | 'cursor' | 'limit'> = {}) =>
    apiRequest<Record<string, unknown>>(`/api/search/filter-options${toQuery(filters)}`),
  searchChat: (token: string, query: string, limit = 20, signal?: AbortSignal) =>
    apiRequest<SearchChatResponse>('/api/search/chat', { method: 'POST', token, body: { query, limit }, signal }),
  performanceSyncRuns: (token: string, cursor?: string) =>
    apiRequest<Page<PerformanceSyncRun>>(`/api/admin/performance-sync-runs${toQuery({ cursor, limit: 20 })}`, { token }),
}
