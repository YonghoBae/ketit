import { useCallback, useMemo } from 'react'
import { useBackBarTitle } from '../../AppShell/backBarTitle'
import { catalogApi } from '../../api/catalog'
import { useAuth } from '../../auth/AuthProvider'
import PerformanceShelf from '../../features/market/PerformanceShelf'
import { useShelf, useWishToggle } from '../../features/market/shelf'
import { useViewedRemoval } from '../../features/market/viewedRemoval'

/**
 * 최근 본 공연(`PERF-VIEW-004`). 단위는 매물이 아니라 공연이다.
 *
 * 20건씩 받고 `더 보기`로 끝까지 이어 받는다(`PERF-VIEW-007`).
 *
 * 행마다 ×로 하나씩, 목록 위 `전체 삭제`로 전부 지운다(`PERF-VIEW-008`). 서버는 조회 기록을
 * 지우지 않고 목록에서 빼는 표시만 남긴다 — 같은 기록이 인기 순위의 근거라서다. 그래서 지운
 * 공연도 다시 보면 목록에 돌아온다.
 */
export default function ApiRecentViewedPage() {
  const { token } = useAuth()
  const load = useMemo(
    () => (token
      ? (signal: AbortSignal, cursor?: string) => catalogApi.viewedPerformances(token, 20, signal, cursor)
      : null),
    [token],
  )
  const { items: loaded, loading, error, hasNext: loadedHasNext, loadingMore, moreError, loadMore } = useShelf(load)
  const removal = useViewedRemoval(token)
  const items = removal.visible(loaded)
  const hasNext = loadedHasNext && !removal.cleared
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
        removal={{ onRemove: removal.remove, onClearAll: removal.clearAll, error: removal.error }}
      />
    </div>
  )
}
