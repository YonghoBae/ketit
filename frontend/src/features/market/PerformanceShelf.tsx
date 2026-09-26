import { Link } from 'react-router'
import type { ShelfPerformance } from '../../api/catalog'
import { ErrorState } from '../common/AsyncState'
import Button from '../common/Button'
import { PerformanceShelfSkeleton } from '../common/Skeleton'
import { EmptyNote } from '../my/ui'
import PerformanceCard from './PerformanceCard'
import WishHeart from './WishHeart'
import { periodLabel } from './period'

/**
 * 최근 본 공연(`PERF-VIEW-004`)과 찜 목록(`PERF-WISH-002`)이 공유하는 목록.
 *
 * 두 화면은 담는 것만 다르고 카드·빈 상태·하트 동작이 같다. 따로 그리면 갈라진다 — 예전에
 * 이 두 화면이 목업 데이터로만 그려지던 탓에 메인 목록과 어긋나 있었다(S15P21B105-117).
 *
 * 하트는 카드 위에 겹쳐 둔다. `PerformanceCard`는 마켓·검색과 공유하는 부품이라 그 안에
 * 찜 버튼을 넣으면 찜과 무관한 화면까지 바뀐다.
 */
export default function PerformanceShelf({
  items,
  loading,
  error,
  emptyText,
  loadingMessage,
  onToggleWish,
  isWished,
  more,
}: {
  items: ShelfPerformance[]
  loading: boolean
  error: Error | null
  emptyText: string
  loadingMessage: string
  onToggleWish: (performanceId: number, wished: boolean) => void
  isWished: (performanceId: number) => boolean
  /** 커서로 이어 받는 상태(`PERF-VIEW-007`·`PERF-WISH-004`). 없으면 `더 보기`를 그리지 않는다. */
  more?: { hasNext: boolean; loading: boolean; error: Error | null; onLoadMore: () => void }
}) {
  if (loading) return <PerformanceShelfSkeleton count={3} message={loadingMessage} />
  if (error) return <ErrorState error={error} title="목록을 불러오지 못했어요." />
  if (items.length === 0) return <EmptyNote action={{ label: '공연 둘러보기', to: '/' }}>{emptyText}</EmptyNote>

  return (
    <div className="flex flex-col gap-6">
    <ul className="grid grid-cols-1 content-start gap-6 md:grid-cols-2 lg:grid-cols-3">
      {items.map((item) => (
        <li key={item.id} className="relative">
          <PerformanceCard
            to={`/performances/${item.id}`}
            item={{
              id: item.id,
              title: item.title,
              genre: item.genre,
              venueName: item.venueName,
              posterUrl: item.posterUrl,
              periodLabel: periodLabel(item.startsOn, item.endsOn),
              availableListingCount: item.availableListingCount,
              lowestUnitPrice: item.lowestUnitPrice,
              dutchListingCount: item.dutchListingCount,
            }}
          />
          {/* 마켓 목록과 같은 부품을 쓴다 — 스크림·크기·상태가 두 화면에서 갈라지면 안 된다. */}
          <WishHeart
            performanceId={item.id}
            title={item.title}
            signedIn
            wished={isWished(item.id)}
            onToggle={() => onToggleWish(item.id, !isWished(item.id))}
          />
        </li>
      ))}
    </ul>
      {/* 받은 카드는 두고 목록 끝에서만 알린다 — 다음 페이지 실패로 앞 페이지를 지울 이유가 없다. */}
      {more?.error
        ? <ErrorState error={more.error} title="다음 목록을 불러오지 못했어요."
            action={<Button variant="secondary" onClick={more.onLoadMore}>다시 시도</Button>} />
        : more?.hasNext && <Button variant="secondary" busy={more.loading} onClick={more.onLoadMore}>더 보기</Button>}
      {/* 목록이 짧으면 화면이 비어 보인다. 빈 자리를 장식으로 채우지 않고 다음 행동을 둔다 —
          이 두 화면의 다음 행동은 하나뿐이다(더 둘러보기). */}
      <Link to="/" className="btn btn-outline min-h-[52px] text-sm font-bold">마켓에서 더 둘러보기</Link>
    </div>
  )
}
