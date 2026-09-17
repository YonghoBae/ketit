import { useCallback, useMemo, useState } from 'react'
import { useBackBarTitle } from '../../AppShell/backBarTitle'
import { catalogApi } from '../../api/catalog'
import { useAuth } from '../../auth/AuthProvider'
import PerformanceShelf from '../../features/market/PerformanceShelf'
import { useShelf, useWishToggle } from '../../features/market/shelf'

/**
 * 찜한 공연(`PERF-WISH-002`).
 *
 * 목업 화면에 있던 `자동인하 / 일반 판매` 탭이 없다. 그 탭은 찜의 단위가 매물이라는 전제에서
 * 나온 것이고, 찜은 공연 단위다(`PERF-WISH-001`) — 한 공연에 두 종류의 매물이 섞여 있으므로
 * 공연을 그 축으로 나눌 수 없다.
 *
 * 매물이 0건인 공연도 목록에 남는다(`PERF-WISH-003`). 찜은 "올라오면 살 생각이 있다"는 뜻이라
 * 매물 유무와 무관하다 — 공연 기간이 끝난 것만 서버가 뺀다.
 */
export default function ApiWishlistPage() {
  const { token } = useAuth()
  const load = useMemo(
    () => (token ? (signal: AbortSignal) => catalogApi.wishedPerformances(token, 20, signal) : null),
    [token],
  )
  const { items, loading, error } = useShelf(load)
  // 해제한 것을 목록에서 바로 지우지 않는다. 잘못 눌렀을 때 되돌릴 자리가 사라지고,
  // 목록이 손가락 아래에서 움직여 다음 카드를 잘못 누른다.
  const [removed, setRemoved] = useState<Set<number>>(new Set())
  useBackBarTitle(`찜한 공연 (${items.length - removed.size})`)

  const initial = useCallback((performanceId: number) => !removed.has(performanceId), [removed])
  const send = useCallback(
    (performanceId: number, wished: boolean) => {
      setRemoved((current) => {
        const next = new Set(current)
        if (wished) next.delete(performanceId)
        else next.add(performanceId)
        return next
      })
      return token
        ? catalogApi.wishPerformance(token, performanceId, wished)
        : Promise.reject(new Error('로그인이 필요합니다.'))
    },
    [token],
  )
  const { isWished, toggle } = useWishToggle(initial, send)

  return (
    <div>
      <h1 className="sr-only">찜한 공연</h1>
      <PerformanceShelf
        items={items}
        loading={loading}
        error={error}
        emptyText="찜한 공연이 없어요"
        loadingMessage="찜한 공연을 불러오는 중이에요."
        isWished={isWished}
        onToggleWish={toggle}
      />
    </div>
  )
}
