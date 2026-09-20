import { useCallback, useMemo, useState } from 'react'
import { useBackBarTitle } from '../../AppShell/backBarTitle'
import { catalogApi } from '../../api/catalog'
import { useAuth } from '../../auth/AuthProvider'
import PerformanceShelf from '../../features/market/PerformanceShelf'
import { useShelf, useWishToggle } from '../../features/market/shelf'
import { TabBar } from '../../features/my/ui'

/**
 * 찜한 공연(`PERF-WISH-002`).
 *
 * 목업 화면에 있던 `자동인하 / 일반 판매` 탭이 없다. 그 탭은 찜의 단위가 매물이라는 전제에서
 * 나온 것이고, 찜은 공연 단위다(`PERF-WISH-001`) — 한 공연에 두 종류의 매물이 섞여 있으므로
 * 공연을 그 축으로 나눌 수 없다.
 *
 * 매물이 0건인 공연도 목록에 남는다(`PERF-WISH-003`). 찜은 "올라오면 살 생각이 있다"는 뜻이라
 * 매물 유무와 무관하다 — 공연 기간이 끝난 것만 서버가 뺀다.
 *
 * <p><b>최근 본 공연을 같은 화면의 탭으로 둔다.</b> 둘 다 "아직 사지 않고 눈여겨본 공연"이고
 * 카드도 같은 {@link PerformanceShelf}다. 예전에는 찜이 MY 타일, 최근 본 티켓이 MY 메뉴로
 * 갈려 있어 같은 성격이 두 층위에 흩어져 있었다. `/my/recent`는 그대로 살아 있다 —
 * 링크와 뒤로가기가 깨지지 않게 두고, 여기서는 탭으로 오간다.
 */
export default function ApiWishlistPage() {
  const { token } = useAuth()
  const [tab, setTab] = useState<'wished' | 'viewed'>('wished')
  const load = useMemo(
    () =>
      token
        ? (signal: AbortSignal) =>
            tab === 'wished'
              ? catalogApi.wishedPerformances(token, 20, signal)
              : catalogApi.viewedPerformances(token, 20, signal)
        : null,
    [token, tab],
  )
  const { items, loading, error } = useShelf(load)
  // 해제한 것을 목록에서 바로 지우지 않는다. 잘못 눌렀을 때 되돌릴 자리가 사라지고,
  // 목록이 손가락 아래에서 움직여 다음 카드를 잘못 누른다.
  const [removed, setRemoved] = useState<Set<number>>(new Set())
  useBackBarTitle(tab === 'wished' ? `찜한 공연 (${items.length - removed.size})` : `최근 본 공연 (${items.length})`)

  // 찜 탭에서는 전부 찜한 것이므로 해제한 것만 빼면 된다. 최근 본 탭은 서버가 준 값을 쓴다.
  const initial = useCallback(
    (performanceId: number) =>
      tab === 'wished'
        ? !removed.has(performanceId)
        : (items.find((item) => item.id === performanceId)?.wished ?? false),
    [tab, removed, items],
  )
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
      <TabBar
        active={tab}
        onSelect={(id) => { setRemoved(new Set()); setTab(id as 'wished' | 'viewed') }}
        // 건수를 적지 않는다. 두 목록 다 20건씩 커서로 받아 총건수를 모르고,
        // 받은 페이지 길이를 총건수인 양 적으면 틀린 수가 된다(TabBar 주석).
        tabs={[{ id: 'wished', label: '찜한 공연' }, { id: 'viewed', label: '최근 본' }]}
      />
      <PerformanceShelf
        items={items}
        loading={loading}
        error={error}
        emptyText={tab === 'wished' ? '찜한 공연이 없어요' : '최근 본 공연이 없어요'}
        loadingMessage={tab === 'wished' ? '찜한 공연을 불러오는 중이에요.' : '최근 본 공연을 불러오는 중이에요.'}
        isWished={isWished}
        onToggleWish={toggle}
      />
    </div>
  )
}
