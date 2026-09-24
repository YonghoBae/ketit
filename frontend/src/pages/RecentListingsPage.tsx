import { useCallback, useState } from 'react'
import { loadRecentListings } from '../api/recentListings'
import { useAuth } from '../auth/AuthProvider'
import { useCursorList } from '../api/useCursorList'
import { ErrorState, LoadingState } from '../features/common/AsyncState'
import Button from '../features/common/Button'
import { ApiListingRow } from '../features/market/ApiListingCard'
import { relativeTime } from '../features/market/relativeTime'
import { EmptyNote } from '../features/my/ui'

/** 한 번에 받는 행 수. 서버 상한과 같다(`LIST-HOME-002`). */
const PAGE_LIMIT = 100

/**
 * 홈 `신규 티켓`의 전체보기(`/recent`). 같은 엔드포인트를 같은 정렬(등록 역순)로
 * 부르고 `limit`과 커서만 다르다.
 *
 * **이 화면이 생기기 전에는 최신 등록 매물을 여섯 건 너머로 볼 방법이 앱에 없었다.** 홈 구획이
 * `더보기`를 달지 않은 것은 검색이 `PRICE_ASC`로 동결돼 있어(`SRCH-FLT-002`) 거기로 보내면
 * "최신순"인 줄 알고 들어간 사람이 가격순 목록을 보게 되기 때문이었다. 전용 커서가 생겨
 * 그 우회가 필요 없어졌다.
 *
 * 세로 한 줄씩 쌓는다. 홈 구획의 2행 가로 스크롤은 홈에서 자리를 아끼려는 짜임이고, 여기서는
 * 아낄 이유가 없다 — 위에서 아래로 읽는 것이 등록 역순과 같은 방향이다.
 */
export default function RecentListingsPage() {
  const [reloadKey, setReloadKey] = useState(0)
  const { token } = useAuth()
  const load = useCallback(
    (cursor: string | undefined, signal: AbortSignal) => loadRecentListings(PAGE_LIMIT, signal, cursor, token),
    [token])
  const { items, pricedAt, loading, loadingMore, error, moreError, hasNext, loadMore } = useCursorList(load, reloadKey)

  if (loading) return <LoadingState message="신규 티켓을 불러오는 중이에요." />
  if (error) {
    return <ErrorState error={error} title="신규 티켓을 불러오지 못했어요."
      action={<Button onClick={() => setReloadKey((value) => value + 1)}>다시 시도</Button>} />
  }
  if (items.length === 0) {
    return <EmptyNote hint="조건을 정해 찾으려면 티켓 검색을 이용해 보세요." action={{ label: '티켓 검색', to: '/search' }}>
      아직 올라온 매물이 없어요
    </EmptyNote>
  }

  // 상대 시각의 기준은 응답의 `pricedAt`이다. 클라이언트 시계를 쓰면 시계가 어긋난 기기에서
  // `3시간 전`이 `방금 전`으로 보인다 — 홈 구획이 같은 이유로 같은 값을 쓴다.
  //
  // 여기 도달했다는 것은 첫 페이지가 성공했다는 뜻이라 `pricedAt`이 항상 있다. 그래도 타입을
  // 속이지 않도록 매물의 등록 시각으로 대체한다(그 경우 `방금 전`이 나오는 도달 불가 분기다).
  // 렌더 중 `Date.now()`를 부르지 않는 이유이기도 하다 — 같은 렌더가 매번 다른 값을 낸다.

  return <div className="grid min-w-0 gap-4">
    <h1 className="sr-only">신규 티켓</h1>
    <ul className="grid min-w-0 gap-4">
      {items.map((item) => <li key={item.listingId} className="min-w-0">
        <ApiListingRow item={item} postedLabel={relativeTime(item.createdAt, pricedAt === null ? Date.parse(item.createdAt) : Date.parse(pricedAt))} />
      </li>)}
    </ul>
    {moreError
      ? <ErrorState error={moreError} title="다음 페이지를 불러오지 못했어요."
          action={<Button variant="secondary" onClick={loadMore} disabled={loadingMore}>다시 시도</Button>} />
      : hasNext && <Button variant="secondary" busy={loadingMore} onClick={loadMore}>매물 더 보기</Button>}
  </div>
}
