import { useCallback, useEffect, useRef, useState } from 'react'
import { catalogApi, type SearchClearedSelection, type SearchFilters } from './catalog'
import type { ListingSummary, PerformanceDetail } from './types'

export type ListingSearchItem = ListingSummary & { performance: PerformanceDetail }

type ListingSearchState = {
  items: ListingSearchItem[]
  loading: boolean
  error: Error | null
  clearedSelections: SearchClearedSelection[]
  /** 다음 페이지 커서. `null`이면 끝까지 받았다. */
  nextCursor: string | null
  loadingMore: boolean
  /** 다음 페이지 오류. 첫 페이지 오류(`error`)와 달리 이미 받은 목록은 그대로 둔다. */
  moreError: Error | null
  retry: () => void
}

type ListingSearchResult = Omit<ListingSearchState, 'nextCursor'> & { hasMore: boolean; loadMore: () => void }

/**
 * 첫 프레임부터 `loading`이다. `false`로 두면 조회가 시작되기 전에 "조건에 맞는 매물이
 * 없어요"가 한 번 번쩍인다 — 아직 아무것도 물어보지 않았는데 없다고 말하는 셈이다.
 * 조회를 하지 않는 경우(`enabled === false`)에는 아래에서 `false`로 되돌린다.
 */
const initialState: Omit<ListingSearchState, 'retry'> = {
  items: [], loading: true, error: null, clearedSelections: [], nextCursor: null, loadingMore: false, moreError: null,
}

/**
 * **첫 페이지만 담는다.** `더 보기`로 이어 받은 페이지는 훅 상태에만 있다. 다시 들어오면 캐시를
 * 먼저 그리고 뒤에서 첫 페이지를 다시 받는데, 캐시에 뒷 페이지까지 두면 그 재조회가 목록을
 * 첫 페이지로 줄이거나, 줄이지 않으려면 갱신되지 않은 뒷 페이지의 가격을 계속 보여 줘야 한다.
 * 뒤로 왔을 때 첫 페이지부터 다시 이어 보는 편이 옛 가격을 보여 주는 것보다 낫다.
 */
type CachedResult = { items: ListingSearchItem[]; clearedSelections: SearchClearedSelection[]; nextCursor: string | null }

/**
 * 같은 조건으로 다시 들어오면 **이전 결과를 먼저 그리고 뒤에서 다시 조회한다.**
 *
 * 티켓을 눌렀다 뒤로 오면 화면이 0.5초쯤 비어 있었다. 페이지가 다시 마운트되면서
 * 아래 250ms 디바운스를 기다린 뒤 검색과 공연 조회를 처음부터 다시 했기 때문이다.
 * 방금 본 목록이 그대로 있는데 빈 화면을 보여줄 이유가 없다.
 *
 * 세션 동안만 사는 메모리 캐시다. 저장소에 남기지 않는 이유는 가격·잔여 수량이 곧
 * 변하는 값이라, 앱을 다시 열었을 때까지 옛 값을 보여주면 안 되기 때문이다.
 */
const cache = new Map<string, CachedResult>()
/** 오래된 것부터 버린다. Map은 삽입 순서를 지키므로 첫 키가 가장 오래된 것이다. */
const CACHE_LIMIT = 20

/** 테스트가 서로의 응답을 물려받지 않도록 비운다(`src/test/setup.ts`에서 매 테스트 전에 부른다). */
export function clearListingSearchCache() {
  cache.clear()
}

/** 매물에 공연 상세를 붙인다. 공연을 못 찾은 매물은 카드를 그릴 수 없으므로 뺀다. */
async function withPerformances(items: ListingSummary[], signal: AbortSignal): Promise<ListingSearchItem[]> {
  const performanceIds = [...new Set(items.map((item) => item.performanceId))]
  const performances = await Promise.all(performanceIds.map((id) => catalogApi.performance(id, signal)))
  const byId = new Map(performances.map((performance) => [performance.id, performance]))
  return items.flatMap((item) => {
    const performance = byId.get(item.performanceId)
    return performance ? [{ ...item, performance }] : []
  })
}

export function useListingSearch(filters: SearchFilters, enabled = true): ListingSearchResult {
  const serializedFilters = JSON.stringify(filters)
  const hydrate = () => {
    const hit = enabled ? cache.get(serializedFilters) : undefined
    return hit ? { ...initialState, ...hit, loading: false } : initialState
  }
  const [state, setState] = useState(hydrate)
  const [shownFilters, setShownFilters] = useState(serializedFilters)
  const [revision, setRevision] = useState(0)
  // 진행 중인 첫 페이지 조회와 다음 페이지 조회. 조건이 바뀌거나 새 조회가 시작되면 앞의 것을
  // 취소한다 — 9월 조건의 두 번째 페이지가 10월 목록 뒤에 붙으면 안 된다.
  const firstPage = useRef<AbortController | null>(null)
  const morePage = useRef<AbortController | null>(null)

  // 조건이 바뀌면 렌더 중에 상태를 맞춘다. 효과에서 하면 한 프레임 동안 **이전 조건의
  // 결과**가 남는다 — 9월을 보다 10월로 넘겼는데 9월 카드가 한 번 더 그려지는 식이다.
  // 조건이 캐시에 있으면 그 결과로, 없으면 로딩으로 되돌린다.
  if (shownFilters !== serializedFilters) {
    setShownFilters(serializedFilters)
    setState(hydrate)
  }

  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    firstPage.current = controller
    morePage.current?.abort()
    let active = true
    const previous = cache.get(serializedFilters)
    const load = async () => {
      // 캐시가 있으면 위에서 이미 그것을 그려 뒀다. `loading`을 켜면 멀쩡한 목록이
      // 스켈레톤으로 바뀌었다가 같은 내용으로 돌아온다 — 다시 조회하는 것은 티 나지 않아야 한다.
      if (!previous) setState((current) => ({ ...current, loading: true, error: null }))
      try {
        const result = await catalogApi.search(JSON.parse(serializedFilters) as SearchFilters, controller.signal)
        const items = await withPerformances(result.items, controller.signal)
        if (!active || controller.signal.aborted) return
        const nextCursor = result.hasNext ? result.nextCursor : null
        if (cache.size >= CACHE_LIMIT && !cache.has(serializedFilters)) {
          cache.delete(cache.keys().next().value as string)
        }
        cache.set(serializedFilters, { items, clearedSelections: result.clearedSelections, nextCursor })
        setState({ ...initialState, items, loading: false, clearedSelections: result.clearedSelections, nextCursor })
      } catch (error) {
        if (!active || controller.signal.aborted) return
        // 뒤에서 돌던 조회가 실패하면 그냥 둔다. 화면에 있는 것은 방금 본 목록이라,
        // 그것을 오류 화면으로 바꾸면 보이던 정보까지 사라진다.
        if (previous) return
        setState({
          ...initialState,
          loading: false,
          error: error instanceof Error ? error : new Error('매물 정보를 불러오지 못했습니다.'),
        })
      }
    }

    // 디바운스는 검색 화면에서 조건을 연달아 바꿀 때 조회를 묶으려는 것이다. 캐시가 있어
    // 이미 목록을 그리고 있다면 기다릴 이유가 없다 — 바로 최신 값을 받아 온다.
    const timer = window.setTimeout(load, previous ? 0 : 250)
    return () => {
      active = false
      controller.abort()
      morePage.current?.abort()
      window.clearTimeout(timer)
    }
  }, [enabled, revision, serializedFilters])

  const { nextCursor, loading, loadingMore } = state
  /**
   * 다음 페이지를 이어 받는다. 자동으로 끝까지 받지 않고 사용자가 누른 만큼만 받는다
   * (`useCursorList`와 같은 규칙). 커서에는 필터가 실려 있지 않으므로 같은 조건을 함께 보낸다.
   */
  const loadMore = useCallback(() => {
    if (!enabled || nextCursor === null || loading || loadingMore) return
    // 캐시를 그린 채 뒤에서 첫 페이지를 다시 받는 중이면 그 조회를 버린다. 늦게 도착한 첫 페이지가
    // 방금 이어 붙인 목록을 첫 페이지로 되돌리기 때문이다.
    firstPage.current?.abort()
    morePage.current?.abort()
    const controller = new AbortController()
    morePage.current = controller
    setState((current) => ({ ...current, loadingMore: true, moreError: null }))
    const load = async () => {
      try {
        const filtersWithCursor = { ...(JSON.parse(serializedFilters) as SearchFilters), cursor: nextCursor }
        const result = await catalogApi.search(filtersWithCursor, controller.signal)
        const items = await withPerformances(result.items, controller.signal)
        if (controller.signal.aborted) return
        // 같은 매물이 두 페이지에 걸쳐 오면(그 사이 가격이 바뀐 경우) 키가 겹친다. 새 것만 붙인다.
        setState((current) => {
          const seen = new Set(current.items.map((item) => item.listingId))
          return {
            ...current,
            items: [...current.items, ...items.filter((item) => !seen.has(item.listingId))],
            nextCursor: result.hasNext ? result.nextCursor : null,
            loadingMore: false,
          }
        })
      } catch (error) {
        if (controller.signal.aborted) return
        setState((current) => ({
          ...current,
          loadingMore: false,
          moreError: error instanceof Error ? error : new Error('다음 매물을 불러오지 못했습니다.'),
        }))
      }
    }
    void load()
  }, [enabled, nextCursor, loading, loadingMore, serializedFilters])

  // 조회를 하지 않는 경우에는 로딩도 아니다. 초기값은 `loading: true`이므로 그대로 내보내면
  // 목업 모드처럼 이 훅을 끄는 화면이 계속 불러오는 중으로 보인다.
  const { nextCursor: shownCursor, ...shown } = enabled ? state : { ...initialState, loading: false }
  return {
    ...shown,
    hasMore: shownCursor !== null,
    loadMore,
    retry: () => setRevision((value) => value + 1),
  }
}
