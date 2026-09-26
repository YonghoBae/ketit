import { useCallback, useState } from 'react'
import { catalogApi } from '../../api/catalog'
import { notifyPerformanceViewed } from '../../api/viewedEvents'

/**
 * 최근 본 목록에서 지우기(`PERF-VIEW-008`). 두 실제 화면(`ApiWishlistPage`의 최근 본 탭,
 * `ApiRecentViewedPage`)이 같이 쓴다.
 *
 * <p><b>한 줄 지우기는 화면에서 먼저 뺀다.</b> 서버를 기다리면 연달아 지울 때 목록이 늦게 따라온다.
 * 실패하면 되돌리고 목록 위에 한 줄로 알린다 — 조용히 되살아나면 지운 줄 알았던 공연이 다시 보여
 * 무엇이 일어났는지 알 수 없다.
 *
 * <p><b>전체 삭제는 서버가 답한 뒤에 비운다.</b> 확인창에서 한 번 더 물은 일괄 동작이라, 실패했는데
 * 목록이 비어 보이면 안 된다. 비운 뒤에는 받지 않은 뒤 페이지도 서버에서 빠졌으므로 `더 보기`를 걷는다.
 *
 * <p>성공하면 `notifyPerformanceViewed`로 우하단 최근 본 버튼의 썸네일을 다시 받게 한다 — 지운
 * 공연이 가장 최근 것이었으면 썸네일이 그다음 공연(또는 하트)으로 바뀌어야 한다.
 */
export function useViewedRemoval(token: string | null) {
  const [hidden, setHidden] = useState<Set<number>>(new Set())
  const [cleared, setCleared] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const remove = useCallback((performanceId: number) => {
    if (!token) return
    setError(null)
    setHidden((current) => new Set(current).add(performanceId))
    catalogApi.hideViewedPerformance(token, performanceId)
      .then(() => notifyPerformanceViewed())
      .catch(() => {
        setHidden((current) => {
          const next = new Set(current)
          next.delete(performanceId)
          return next
        })
        setError('최근 본 목록에서 지우지 못했어요. 잠시 후 다시 시도해 주세요.')
      })
  }, [token])

  const clearAll = useCallback(async () => {
    if (!token) throw new Error('로그인이 필요합니다.')
    await catalogApi.hideViewedPerformance(token)
    setError(null)
    setCleared(true)
    notifyPerformanceViewed()
  }, [token])

  /** 탭을 바꾸면 처음부터 다시 받으므로 지운 표시도 버린다. */
  const reset = useCallback(() => {
    setHidden(new Set())
    setCleared(false)
    setError(null)
  }, [])

  const visible = useCallback(
    <T extends { id: number }>(items: T[]) => (cleared ? [] : items.filter((item) => !hidden.has(item.id))),
    [cleared, hidden],
  )

  return { remove, clearAll, reset, visible, cleared, error }
}
