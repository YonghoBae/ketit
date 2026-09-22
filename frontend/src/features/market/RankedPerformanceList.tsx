import type { PopularPerformance } from '../../api/usePopularShelf'
import type { useWishedIds } from './wish'
import PerformanceCard from './PerformanceCard'
import WishHeart from './WishHeart'
import { periodLabel } from './period'

type WishState = ReturnType<typeof useWishedIds>

/**
 * 홈 `인기 순위` 선반의 카드들. 가로 트랙(`Carousel`) 한 칸씩이라 폭을 160px로 고정한다.
 *
 * 전체보기(`/ranking`)는 이것을 쓰지 않는다 — 거기는 번호가 이어지는 세로 목록이고
 * `RankingRow`가 그린다(2026-09-23). 예전에는 같은 카드를 격자로만 바꿔 놓아서 전체보기가
 * 홈보다 더 주는 것이 없었고, 장르당 1~3건인 데이터에서 격자의 빈 칸만 눈에 띄었다.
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
              lowestUnitPrice: item.lowestUnitPrice,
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
