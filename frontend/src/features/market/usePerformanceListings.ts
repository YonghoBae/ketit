import { useCallback, useEffect, useState } from 'react'
import { catalogApi } from '../../api/catalog'
import type { ListingSummary } from '../../api/types'

/** 한 번에 받는 건수. 공연 상세 첫 화면에 카드 스무 장이면 충분하고, 나머지는 `더 보기`다. */
export const PERFORMANCE_LISTINGS_PAGE_SIZE = 20

export type PerformanceListingsState = {
  items: ListingSummary[]
  loading: boolean
  error: Error | null
  hasNext: boolean
  more: { loading: boolean; error: Error | null; loadMore: () => void }
}

/** 한 조건(`key`)으로 받은 결과. 조건이 바뀌면 렌더 중에 버린 것으로 읽는다. */
type Loaded = {
  key: string
  items: ListingSummary[]
  cursor: string | null
  error: Error | null
  moreLoading: boolean
  moreError: Error | null
}

const failure = (cause: unknown) => (cause instanceof Error ? cause : new Error('매물을 불러오지 못했습니다.'))

/**
 * PERF-BROWSE-002: 그 공연의 매물을 회차·좌석 등급으로 좁혀 받는다. 두 축 모두 서버가 좁힌다.
 *
 * 커서는 정렬 키만 담으므로 `더 보기`도 같은 회차·등급을 다시 싣는다. 조건이 바뀌면 처음부터
 * 다시 받고, 그 사이 도착한 이전 조건의 응답은 버린다. 다음 페이지가 실패하면 받은 목록은 두고
 * 그 자리에서 다시 시도하게 한다.
 */
export function usePerformanceListings(
  performanceId: number | null,
  sessionId: number | null,
  seatGrade: string | null,
): PerformanceListingsState {
  const key = `${performanceId}|${sessionId}|${seatGrade}`
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const current = loaded?.key === key ? loaded : null

  useEffect(() => {
    if (performanceId === null) return
    const controller = new AbortController()
    catalogApi.performanceListings(
      performanceId,
      { sessionId: sessionId ?? undefined, seatGrade: seatGrade ?? undefined, limit: PERFORMANCE_LISTINGS_PAGE_SIZE },
      controller.signal,
    ).then((page) => {
      setLoaded({ key, items: page.items, cursor: page.hasNext ? page.nextCursor : null, error: null, moreLoading: false, moreError: null })
    }).catch((cause) => {
      if (controller.signal.aborted) return
      setLoaded({ key, items: [], cursor: null, error: failure(cause), moreLoading: false, moreError: null })
    })
    return () => controller.abort()
  }, [key, performanceId, sessionId, seatGrade])

  const cursor = current?.cursor ?? null
  const moreLoading = current?.moreLoading ?? false
  const loadMore = useCallback(() => {
    if (performanceId === null || cursor === null || moreLoading) return
    const sameKey = (state: Loaded | null): state is Loaded => state?.key === key
    setLoaded((state) => (sameKey(state) ? { ...state, moreLoading: true, moreError: null } : state))
    catalogApi.performanceListings(
      performanceId,
      { sessionId: sessionId ?? undefined, seatGrade: seatGrade ?? undefined, cursor, limit: PERFORMANCE_LISTINGS_PAGE_SIZE },
    ).then((page) => {
      setLoaded((state) => (sameKey(state)
        ? { ...state, items: [...state.items, ...page.items], cursor: page.hasNext ? page.nextCursor : null, moreLoading: false }
        : state))
    }).catch((cause) => {
      setLoaded((state) => (sameKey(state) ? { ...state, moreLoading: false, moreError: failure(cause) } : state))
    })
  }, [key, performanceId, sessionId, seatGrade, cursor, moreLoading])

  return {
    items: current?.items ?? [],
    loading: current === null,
    error: current?.error ?? null,
    hasNext: cursor !== null,
    more: { loading: moreLoading, error: current?.moreError ?? null, loadMore },
  }
}
