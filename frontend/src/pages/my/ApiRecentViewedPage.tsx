import { useCallback, useMemo } from 'react'
import { useBackBarTitle } from '../../AppShell/backBarTitle'
import { catalogApi } from '../../api/catalog'
import { useAuth } from '../../auth/AuthProvider'
import PerformanceShelf from '../../features/market/PerformanceShelf'
import { useShelf, useWishToggle } from '../../features/market/shelf'

/**
 * 최근 본 공연(`PERF-VIEW-004`). 단위는 매물이 아니라 공연이다.
 *
 * 20건씩 받고 `더 보기`로 끝까지 이어 받는다(`PERF-VIEW-007`).
 *
 * 원본 시안의 `전체 삭제`가 없다. 같은 기록이 인기 목록의 근거이기도 해서 열람 쪽에서 지우면
 * 집계가 함께 사라진다 — 시안의 그 버튼은 원래 동작이 없었다.
 */
export default function ApiRecentViewedPage() {
  const { token } = useAuth()
  const load = useMemo(
    () => (token
      ? (signal: AbortSignal, cursor?: string) => catalogApi.viewedPerformances(token, 20, signal, cursor)
      : null),
    [token],
  )
  const { items, loading, error, hasNext, loadingMore, moreError, loadMore } = useShelf(load)
  // 건수는 끝까지 받았을 때만 적는다. 뒤가 남았는데 받은 수를 적으면 총건수처럼 읽힌다.
  useBackBarTitle(hasNext ? '최근 본 공연' : `최근 본 공연 (${items.length})`)

  const initial = useCallback(
    (performanceId: number) => items.find((item) => item.id === performanceId)?.wished ?? false,
    [items],
  )
  const send = useCallback(
    (performanceId: number, wished: boolean) =>
      token ? catalogApi.wishPerformance(token, performanceId, wished) : Promise.reject(new Error('로그인이 필요합니다.')),
    [token],
  )
  const { isWished, toggle } = useWishToggle(initial, send)

  return (
    <div>
      <h1 className="sr-only">최근 본 공연</h1>
      <PerformanceShelf
        items={items}
        loading={loading}
        error={error}
        emptyText="최근 본 공연이 없어요"
        loadingMessage="최근 본 공연을 불러오는 중이에요."
        isWished={isWished}
        onToggleWish={toggle}
        more={{ hasNext, loading: loadingMore, error: moreError, onLoadMore: loadMore }}
      />
    </div>
  )
}
