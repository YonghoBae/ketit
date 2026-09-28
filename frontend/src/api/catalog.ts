import { ApiError, apiRequest, toQuery, type Page } from './client'
import type { ListingSummary, PerformanceDetail, PerformanceListItem, PerformanceSession } from './types'

export type SearchFilters = {
  dateFrom?: string; dateTo?: string; time?: 'MORNING' | 'AFTERNOON' | 'EVENING'
  seatTypes?: string[]; seatGrades?: string[]; floors?: number[]; zones?: string[]
  maxFrontNumber?: number; quantity?: number; adjacentOnly?: boolean; keyword?: string
  deliveryMethods?: string[]; genres?: string[]; sort?: 'PRICE_ASC'; cursor?: string; limit?: number
  /** 챗봇이 주제를 해석해 고른 공연(SRCH-FLT-011). 사람이 고르는 필터가 아니라 다음 요청으로 옮기는 값이다. */
  performanceIds?: number[]
  /** 장당 유효단가 상한(원, SRCH-FLT-012). */
  maxUnitPrice?: number
  /** 관람자 만 나이(SRCH-FLT-013). 관람연령이 이보다 높다고 확인된 공연을 뺀다. */
  viewerAge?: number
  /** 주제 칩의 이름. **서버에 보내지 않는다** — 조건은 `performanceIds`이고 이건 사람이 읽는 라벨이다(SRCH-BOT-023). */
  theme?: string
}

/** 인기 목록. `windowHours`를 서버가 주므로 화면이 창 길이를 숫자로 박지 않는다. */
export type PopularPerformances = {
  items: {
    performanceId: number
    title: string
    genre: string | null
    venueName: string | null
    posterUrl: string | null
    startsOn: string
    endsOn: string
    viewerCount: number
    listingCount: number
    dutchListingCount: number
    /** NORMAL 매물이 없으면 null. 0이나 정가로 대체하지 않는다(PERF-BROWSE-001) */
    lowestNormalPrice: number | null
    /** 더치의 조회 시점 계산값을 포함한 최저 유효단가. 공연 카드가 적는 값이다(PERF-BROWSE-001) */
    lowestUnitPrice: number
  }[]
  windowHours: number
}

/**
 * 장르를 화면에 적을 때의 이름. 값은 그대로 두고 라벨만 바꾼다.
 *
 * KOPIS에는 `콘서트` 장르가 없고 그 공연들이 `대중음악`에 들어 있다. 표를 구하러 온
 * 사람이 찾는 말은 `콘서트`라, 화면에서만 그렇게 부른다. `대중음악`은 서버에 보내는
 * 필터 값이므로 절대 바꾸지 않는다 — 여기서 바꾸면 검색이 0건이 된다.
 *
 * 장르 이름이 보이는 자리는 전부 이 함수를 거친다(홈 탭·순위 제목·검색 필터·공연 상세).
 * 한 곳만 빼먹으면 같은 장르가 화면마다 다른 이름이 된다.
 */
export const genreLabel = (genre: string) => (genre === '대중음악' ? '콘서트' : genre)

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const isInteger = (value: unknown): value is number => Number.isSafeInteger(value)
const isNullableString = (value: unknown): value is string | null => value === null || typeof value === 'string'
const isNullableInteger = (value: unknown): value is number | null => value === null || isInteger(value)
const isDateTime = (value: unknown): value is string =>
  typeof value === 'string' && Number.isFinite(Date.parse(value))

function invalidPopularResponse(): never {
  throw new ApiError(0, 'INVALID_RESPONSE', '인기 공연 응답 형식을 확인할 수 없습니다.')
}

function mapPopularItem(value: unknown): PopularPerformances['items'][number] {
  if (
    !isObject(value)
    || !isInteger(value.performanceId) || typeof value.title !== 'string' || !isNullableString(value.genre)
    || !isNullableString(value.venueName) || !isNullableString(value.posterUrl)
    || !isDateTime(value.startsOn) || !isDateTime(value.endsOn)
    || !isInteger(value.viewerCount) || !isInteger(value.listingCount) || !isInteger(value.dutchListingCount)
    || !isNullableInteger(value.lowestNormalPrice) || !isInteger(value.lowestUnitPrice)
  ) invalidPopularResponse()
  return value as PopularPerformances['items'][number]
}

function mapPopularPerformances(value: unknown): PopularPerformances {
  if (!isObject(value) || !Array.isArray(value.items) || !isInteger(value.windowHours)) invalidPopularResponse()
  return { items: value.items.map(mapPopularItem), windowHours: value.windowHours }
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
    keyword: string | null; deliveryMethods: string[]; genres: string[]; performanceIds?: number[]; maxUnitPrice?: number | null; viewerAge?: number | null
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

/**
 * 내 공연 선반의 한 칸(`PERF-VIEW-004`·`PERF-WISH-002`).
 *
 * 집계 세 필드는 공연 목록(`GET /api/performances`)과 **이름까지 같다.** 화면이 같은
 * `PerformanceCard`를 쓰기 때문이고, 값도 같은 판정에서 나온다(`PERF-BROWSE-001`).
 */
export type ShelfPerformance = {
  id: number
  title: string
  genre: string | null
  venueName: string | null
  posterUrl: string | null
  startsOn: string
  endsOn: string
  availableListingCount: number
  /** NORMAL 매물이 없으면 null이다. 0이나 정가로 대체하지 않는다. */
  lowestNormalPrice: number | null
  dutchListingCount: number
  /** 더치 현재가를 포함한 조회 시각의 최저가. 카드가 적는 값이며 매물이 0건이면 null이다 */
  lowestUnitPrice: number | null
}

export type ViewedPerformance = ShelfPerformance & { viewedAt: string; wished: boolean }
export type WishedPerformance = ShelfPerformance & { wishedAt: string }
/** 선반 한 페이지. 공통 커서 모양이다(trade-api.md §1.3) — 마지막 페이지면 `nextCursor`가 null이다. */
export type ShelfPage<T> = { items: T[]; nextCursor: string | null; hasNext: boolean }

export type PerformanceSyncFailureReason = 'REQUIRED_FIELD_MISSING' | 'MALFORMED_RESPONSE' | 'KOPIS_CALL_FAILED' | 'PERSIST_FAILED'
export type PerformanceSyncRun = {
  id: number; startedAt: string; finishedAt: string | null
  attemptedCount: number; createdCount: number; updatedCount: number; skippedCount: number
  budgetExhausted: boolean
  failures: { kopisId: string; reason: PerformanceSyncFailureReason }[]
  /** 실행 자체가 끊긴 사유. 정상 종료면 `null`이다(`PERF-BATCH-006`). */
  abortedReason: string | null
}

export const catalogApi = {
  performances: (params: { q?: string; genre?: string; startsFrom?: string; startsTo?: string; hasAvailableListings?: boolean; cursor?: string; limit?: number } = {}) =>
    apiRequest<Page<PerformanceListItem>>(`/api/performances${toQuery(params)}`),
  /** 적재된 장르와 장르별 공연 수(`PERF-BROWSE-003`). 화면이 장르를 하드코딩하지 않는 근거다. */
  performanceGenres: (hasAvailableListings = true, signal?: AbortSignal) =>
    apiRequest<{ items: { genre: string; performanceCount: number }[] }>(
      `/api/performances/genres${toQuery({ hasAvailableListings })}`, { signal }),
  /**
   * 인기 순위에 오른 공연이 있는 장르(`PERF-VIEW-006`). 위의 `performanceGenres`와 **축이 다르다** —
   * 그쪽은 매물이 있는 공연을 세고 이쪽은 순위에 실제로 오른 공연만 센다. 순위 선반의 장르 탭은
   * 이것을 써야 뜨는 탭마다 결과가 있다.
   */
  popularGenres: (signal?: AbortSignal) =>
    apiRequest<{ items: { genre: string; performanceCount: number }[] }>(
      '/api/performances/popular/genres', { signal }),
  // PERF-BROWSE-002. 공연은 검색 필터가 아니라 진입점이라 경로에 들어간다 — /api/search/listings에
  // performanceId를 붙이는 경로는 없다(SRCH-FLT-001의 필터 집합은 닫혀 있다).
  performanceListings: (id: number, params: { sessionId?: number; seatGrade?: string; cursor?: string; limit?: number } = {}, signal?: AbortSignal) =>
    apiRequest<Page<ListingSummary>>(`/api/performances/${id}/listings${toQuery(params)}`, { signal }),
  performance: (id: number, signal?: AbortSignal) => apiRequest<PerformanceDetail>(`/api/performances/${id}`, { signal }),
  seatGrades: (id: number) => apiRequest<{ performanceId: number; seatGradeParsed: boolean; faceValueInputRequired: boolean; grades: { name: string; faceValue: number }[] }>(`/api/performances/${id}/seat-grades`),
  /** 기본은 앞으로의 회차만이다(판매·자동구매 등록). 지난 회차까지 필요하면 `upcomingOnly: false`를 준다. */
  sessions: (id: number, cursor?: string, { upcomingOnly = true }: { upcomingOnly?: boolean } = {}) =>
    apiRequest<Page<PerformanceSession>>(`/api/performances/${id}/sessions${toQuery({ upcomingOnly, limit: 100, cursor })}`),

  /**
   * 자동구매 조건으로 걸 수 있는 층·구역 후보(`AP-REG-009`). 그 공연에 지금 등록된 구매 가능
   * 매물에서 모은 값이고, 구매자는 여기 없는 값을 걸 수 없다 — 자유 입력을 받으면 판매자 표기와
   * 어긋나 영원히 안 잡히는 조건이 만들어진다.
   */
  seatOptions: (id: number, signal?: AbortSignal) =>
    apiRequest<{ performanceId: number; floors: { value: number; count: number }[]; zones: { value: string; count: number }[] }>(
      `/api/performances/${id}/seat-options`, { signal }),
  /** 관리자가 등록한 공연별 공식 구역. 빈 배열이면 아직 관리 데이터가 없는 공연이다. */
  seatZones: (id: number, signal?: AbortSignal) =>
    apiRequest<{ performanceId: number; zones: string[] }>(`/api/performances/${id}/seat-zones`, { signal }),
  /** 최근 24시간 조회가 많은 공연(`PERF-VIEW-002`). 공개 읽기다. `genre`를 주면 그 장르로 좁힌다(`PERF-VIEW-005`). */
  popularPerformances: async (params: { limit?: number; genre?: string } = {}, signal?: AbortSignal) =>
    mapPopularPerformances(await apiRequest<unknown>(`/api/performances/popular${toQuery({ limit: 5, ...params })}`, { signal })),
  /** 공연을 보았다는 기록(`PERF-VIEW-001`) — 공연 상세와 매물(티켓) 상세가 부른다. 같은 회원·공연은 서버가 한 시간에 한 번만 센다. */
  recordPerformanceView: (token: string, id: number) =>
    apiRequest<void>(`/api/performances/${id}/views`, { method: 'POST', token }),
  /**
   * 본인이 최근에 본 공연(`PERF-VIEW-004`). 공연당 한 줄이고 최근 순이다.
   * `cursor`를 주면 그 뒤를 이어 받는다(`PERF-VIEW-007`).
   */
  viewedPerformances: (token: string, limit = 20, signal?: AbortSignal, cursor?: string) =>
    apiRequest<ShelfPage<ViewedPerformance>>(`/api/performances/viewed${toQuery({ limit, cursor })}`, { token, signal }),
  /**
   * 최근 본 목록에서 지운다(`PERF-VIEW-008`). `id`를 주면 그 공연 하나, 없으면 전부다.
   * 조회 기록은 서버가 지우지 않으므로 인기 순위는 그대로이고, 다시 보면 목록에 돌아온다.
   * 본 적이 없는 공연도 204다 — 멱등하다.
   */
  hideViewedPerformance: (token: string, id?: number) =>
    apiRequest<void>(id === undefined ? '/api/performances/viewed' : `/api/performances/viewed/${id}`, { method: 'DELETE', token }),
  /**
   * 찜한 공연(`PERF-WISH-002`). 공연 기간이 끝난 공연은 서버가 빼고 돌려준다.
   * `cursor`를 주면 그 뒤를 이어 받는다(`PERF-WISH-004`).
   */
  wishedPerformances: (token: string, limit = 20, signal?: AbortSignal, cursor?: string) =>
    apiRequest<ShelfPage<WishedPerformance>>(`/api/performances/wishes${toQuery({ limit, cursor })}`, { token, signal }),
  /** 내가 찜한 공연 식별자 전체. 목록이 카드마다 묻지 않고 하트를 겹쳐 그리는 근거다. */
  wishedIds: (token: string, signal?: AbortSignal) =>
    apiRequest<{ performanceIds: number[] }>('/api/performances/wished-ids', { token, signal }),
  /** 그 공연을 찜했는지(`PERF-WISH-001`). 공연 상세는 공개 읽기라 회원별 값을 담지 않는다. */
  wishState: (token: string, id: number, signal?: AbortSignal) =>
    apiRequest<{ wished: boolean }>(`/api/performances/${id}/wish`, { token, signal }),
  /** 찜하기·해제. 둘 다 멱등하다 — 같은 상태로 두 번 눌러도 성공이다(`PERF-WISH-001`). */
  wishPerformance: (token: string, id: number, wished: boolean) =>
    apiRequest<void>(`/api/performances/${id}/wish`, { method: wished ? 'PUT' : 'DELETE', token }),
  // `theme`은 칩 라벨이라 떼고 보낸다. 스키마에 없는 파라미터는 400이다.
  search: ({ theme: _theme, ...filters }: SearchFilters = {}, signal?: AbortSignal) => apiRequest<Page<ListingSummary> & { clearedSelections: SearchClearedSelection[] }>(`/api/search/listings${toQuery(filters)}`, { signal }),
  filterOptions: ({ theme: _theme, ...filters }: Omit<SearchFilters, 'sort' | 'cursor' | 'limit'> = {}) =>
    apiRequest<Record<string, unknown>>(`/api/search/filter-options${toQuery(filters)}`),
  searchChat: (token: string, query: string, limit = 20, signal?: AbortSignal) =>
    apiRequest<SearchChatResponse>('/api/search/chat', { method: 'POST', token, body: { query, limit }, signal }),
  performanceSyncRuns: (token: string, cursor?: string) =>
    apiRequest<Page<PerformanceSyncRun>>(`/api/admin/performance-sync-runs${toQuery({ cursor, limit: 20 })}`, { token }),
}
