import { useCallback, useMemo, useState } from 'react'
import { useLocation } from 'react-router'
import { useBackBarTitle } from '../../AppShell/backBarTitle'
import { useBackBarParent } from '../../AppShell/backBarParent'
import { recentShortcutReturnTo } from '../../AppShell/recentShortcutReturnTo'
import { catalogApi, type ViewedPerformance, type WishedPerformance } from '../../api/catalog'
import { useAuth } from '../../auth/AuthProvider'
import PerformanceShelf from '../../features/market/PerformanceShelf'
import { useShelf, useWishToggle, type ShelfLoader } from '../../features/market/shelf'
import { useViewedRemoval } from '../../features/market/viewedRemoval'
import { TabBar } from '../../features/my/ui'
import { useWishlistTab } from './wishlistTab'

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
 *
 * <p>최근 본 탭에서만 행마다 ×와 목록 위 `전체 삭제`가 있다(`PERF-VIEW-008`). 찜 탭에서 지우는
 * 것은 하트다.
 */
/** 두 탭이 같은 선반에 올라간다. 찜 목록에는 `wished`가 없고 최근 본 목록에만 있다. */
type ShelfItem = ViewedPerformance | WishedPerformance

/** 최근 본 항목만 서버가 찜 여부를 준다. 찜 목록 쪽에는 그 필드가 아예 없다. */
function wishedOf(item: ShelfItem | undefined) {
  return item && 'wished' in item ? item.wished : false
}

export default function ApiWishlistPage() {
  const { token } = useAuth()
  const location = useLocation()
  // 플로팅 바로가기에서 온 경우에만 그 출발 화면으로 돌아간다. 직접 진입은 라우트 기본값(MY)을 쓴다.
  useBackBarParent(recentShortcutReturnTo(location.state))
  const [tab, setTab] = useWishlistTab()
  // 두 탭이 서로 다른 타입을 준다. 반환 타입을 적지 않으면 추론이
  // `Promise<ShelfPage<Wished>> | Promise<ShelfPage<Viewed>>`가 되고, useShelf가 요구하는
  // `ShelfLoader<T>` 한 꼴로 합쳐지지 않는다(빌드 67이 여기서 깨졌다).
  // 두 탭 다 20건씩 받고 `더 보기`로 끝까지 이어 받는다(`PERF-WISH-004`·`PERF-VIEW-007`).
  const load = useMemo<ShelfLoader<ShelfItem> | null>(
    () =>
      token
        ? (signal: AbortSignal, cursor?: string) =>
            tab === 'wished'
              ? catalogApi.wishedPerformances(token, 20, signal, cursor)
              : catalogApi.viewedPerformances(token, 20, signal, cursor)
        : null,
    [token, tab],
  )
  const { items: loaded, loading, error, hasNext: loadedHasNext, loadingMore, moreError, loadMore } = useShelf(load)
  const removal = useViewedRemoval(token)
  const items = tab === 'viewed' ? removal.visible(loaded) : loaded
  const hasNext = loadedHasNext && !(tab === 'viewed' && removal.cleared)
  // 해제한 것을 목록에서 바로 지우지 않는다. 잘못 눌렀을 때 되돌릴 자리가 사라지고,
  // 목록이 손가락 아래에서 움직여 다음 카드를 잘못 누른다.
  const [removed, setRemoved] = useState<Set<number>>(new Set())
  // 건수는 끝까지 받았을 때만 적는다. 뒤가 남았는데 받은 수를 적으면 총건수처럼 읽힌다.
  const label = tab === 'wished' ? '찜한 공연' : '최근 본 공연'
  useBackBarTitle(hasNext ? label : `${label} (${tab === 'wished' ? items.length - removed.size : items.length})`)

  // 찜 탭에서는 전부 찜한 것이므로 해제한 것만 빼면 된다. 최근 본 탭은 서버가 준 값을 쓴다.
  const initial = useCallback(
    (performanceId: number) =>
      tab === 'wished'
        ? !removed.has(performanceId)
        : wishedOf(items.find((item) => item.id === performanceId)),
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
        onSelect={(id) => { setRemoved(new Set()); removal.reset(); setTab(id) }}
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
        more={{ hasNext, loading: loadingMore, error: moreError, onLoadMore: loadMore }}
        removal={tab === 'viewed'
          ? { onRemove: removal.remove, onClearAll: removal.clearAll, error: removal.error }
          : undefined}
      />
    </div>
  )
}
