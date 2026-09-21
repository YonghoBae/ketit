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

type CachedResult = { items: ListingSearchItem[]; clearedSelections: SearchClearedSelection[] }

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

export function useListingSearch(filters: SearchFilters, enabled = true): ListingSearchState {
  const serializedFilters = JSON.stringify(filters)
  const hydrate = () => {
    const hit = enabled ? cache.get(serializedFilters) : undefined
    return hit ? { ...hit, loading: false, error: null } : initialState
  }
  const [state, setState] = useState(hydrate)
  const [shownFilters, setShownFilters] = useState(serializedFilters)
  const [revision, setRevision] = useState(0)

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
    let active = true
    const previous = cache.get(serializedFilters)
    const load = async () => {
      // 캐시가 있으면 위에서 이미 그것을 그려 뒀다. `loading`을 켜면 멀쩡한 목록이
      // 스켈레톤으로 바뀌었다가 같은 내용으로 돌아온다 — 다시 조회하는 것은 티 나지 않아야 한다.
      if (!previous) setState((current) => ({ ...current, loading: true, error: null }))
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
        if (cache.size >= CACHE_LIMIT && !cache.has(serializedFilters)) {
          cache.delete(cache.keys().next().value as string)
        }
        cache.set(serializedFilters, { items, clearedSelections: result.clearedSelections })
        setState({ items, loading: false, error: null, clearedSelections: result.clearedSelections })
      } catch (error) {
        if (!active || controller.signal.aborted) return
        // 뒤에서 돌던 조회가 실패하면 그냥 둔다. 화면에 있는 것은 방금 본 목록이라,
        // 그것을 오류 화면으로 바꾸면 보이던 정보까지 사라진다.
        if (previous) return
        setState({
          items: [],
          loading: false,
          error: error instanceof Error ? error : new Error('매물 정보를 불러오지 못했습니다.'),
          clearedSelections: [],
        })
      }
    }

    // 디바운스는 검색 화면에서 조건을 연달아 바꿀 때 조회를 묶으려는 것이다. 캐시가 있어
    // 이미 목록을 그리고 있다면 기다릴 이유가 없다 — 바로 최신 값을 받아 온다.
    const timer = window.setTimeout(load, previous ? 0 : 250)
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
