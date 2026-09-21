import { useEffect } from 'react'
import { usePopularShelf, type PopularPerformance } from '../../api/usePopularShelf'
import type { useWishedIds } from './wish'
import { ErrorState } from '../common/AsyncState'
import { PerformanceShelfSkeleton } from '../common/Skeleton'
import Button from '../common/Button'
import HomeShelf from './HomeShelf'
import PerformanceCard from './PerformanceCard'
import WishHeart from './WishHeart'
import { periodLabel } from './period'

type WishState = ReturnType<typeof useWishedIds>

/**
 * `usePopularShelf` 목록 한 장을 카드로 그린다. `PopularShelfSection`(홈, 이미 호출한
 * `usePopularShelf` 결과를 그대로 넘긴다)과 `GenreRankingShelf` 아래 두 곳에서 쓴다 —
 * 카드마다 순위·위시 버튼을 붙이는 마크업이 갈라지지 않게 여기 하나에 둔다.
 */
export function RankedPerformanceList({ items, wish }: { items: PopularPerformance[]; wish: WishState }) {
  return (
    <>
      {items.map((item, index) => (
        <li key={item.performanceId} className="relative w-40 shrink-0">
          <PerformanceCard
            to={`/performances/${item.performanceId}`}
            rank={index + 1}
            item={{
              id: item.performanceId,
              title: item.title,
              genre: item.genre,
              venueName: item.venueName,
              posterUrl: item.posterUrl,
              periodLabel: periodLabel(item.startsOn, item.endsOn),
              availableListingCount: item.listingCount,
              lowestNormalPrice: item.lowestNormalPrice,
              dutchListingCount: item.dutchListingCount,
            }}
          />
          <WishHeart
            performanceId={item.performanceId}
            title={item.title}
            signedIn={wish.signedIn}
            wished={wish.isWished(item.performanceId)}
            onToggle={wish.toggle}
          />
        </li>
      ))}
    </>
  )
}

/**
 * 장르 하나의 "인기 순위" 선반. 자기 `usePopularShelf(genre)`를 직접 부른다 — `RankingPage`가
 * 장르마다 이 컴포넌트 하나씩 세로로 쌓아 각자 로드하고 각자 5건 미만이면 숨는다.
 *
 * `PopularShelfSection`은 쓰지 않는다 — 거기는 장르 칩과 선반이 같은 로딩 상태를 보여줘야
 * 해서 `usePopularShelf`를 직접 부르고, 이 컴포넌트를 감싸면 같은 장르를 두 번 요청하게 된다.
 *
 * `onSettled`는 `RankingPage`가 "장르는 있는데 전부 5건 미만이라 화면이 통째로 비었다"를
 * "장르가 실패해서 아무것도 못 그렸다"와 구분하는 데 쓴다 — 이 컴포넌트는 실패해도 5건
 * 미만이어도 조용히(`null` 또는 자기 `ErrorState`) 그리므로, 부모가 직접 `usePopularShelf`를
 * 또 부르지 않고도 결과를 알 방법이 이것뿐이다. 실패를 빈 것과 같이 취급하면 안 된다 —
 * 서버가 고장났는데 "볼 게 없다"고 말하면 사용자가 다시 시도해 볼 이유를 잃는다.
 *
 * `wish`는 `useWishedIds()`를 직접 부르지 않고 부모(`RankingPage`)에서 받는다 — 장르마다
 * 이 컴포넌트가 하나씩 서므로, 각자 부르면 장르 수만큼 `/api/performances/wished-ids`를
 * 부르고 서로 다른 시점에 응답을 받은 Set 아홉 개가 어긋날 수 있다(S15P21B105-200 최종 리뷰 I2).
 */
export type ShelfOutcome = 'content' | 'empty' | 'error'

export default function GenreRankingShelf({ genre, title, wish, onSettled }: {
  genre: string
  title: string
  wish: ReturnType<typeof useWishedIds>
  onSettled?: (genre: string, outcome: ShelfOutcome) => void
}) {
  const { items, loading, error, retry } = usePopularShelf(genre)

  useEffect(() => {
    if (loading) return
    onSettled?.(genre, error ? 'error' : items.length > 0 ? 'content' : 'empty')
    // onSettled는 렌더마다 새 함수라 의도적으로 뺀다 — genre별 로딩 완료 시점에만 부르면 된다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, error, items.length, genre])

  if (loading) return <PerformanceShelfSkeleton count={3} message={`${title}을 불러오는 중이에요.`} />
  if (error) return <ErrorState error={error} title={`${title}을 불러오지 못했어요.`} action={<Button onClick={retry}>다시 시도</Button>} />
  if (items.length === 0) return null

  return (
    <HomeShelf title={title} label="최근 조회수 순 공연 목록">
      <RankedPerformanceList items={items} wish={wish} />
    </HomeShelf>
  )
}
