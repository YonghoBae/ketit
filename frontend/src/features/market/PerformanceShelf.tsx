import { useState } from 'react'
import { Link } from 'react-router'
import type { ShelfPerformance } from '../../api/catalog'
import { ErrorState } from '../common/AsyncState'
import Button from '../common/Button'
import { PerformanceRowListSkeleton } from '../common/Skeleton'
import { EmptyNote } from '../my/ui'
import PerformanceShelfRow from './PerformanceShelfRow'

/**
 * 최근 본 공연(`PERF-VIEW-004`)과 찜 목록(`PERF-WISH-002`)이 공유하는 목록.
 *
 * 두 화면은 담는 것만 다르고 카드·빈 상태·하트 동작이 같다. 따로 그리면 갈라진다 — 예전에
 * 이 두 화면이 목업 데이터로만 그려지던 탓에 메인 목록과 어긋나 있었다(S15P21B105-117).
 *
 * 한 줄은 `PerformanceShelfRow`(작은 포스터 + 글)다. 예전에는 마켓·검색의 `PerformanceCard`를
 * 썼는데 포스터가 폭 전체라 412px에서 한 화면에 한두 개만 보였다(S15P21B105-383).
 * 최근 본 탭의 항목은 `viewedAt`을 갖고 있어 행이 언제 봤는지를 함께 적는다.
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
  items: (ShelfPerformance & { viewedAt?: string })[]
  loading: boolean
  error: Error | null
  emptyText: string
  loadingMessage: string
  onToggleWish: (performanceId: number, wished: boolean) => void
  isWished: (performanceId: number) => boolean
  /** 커서로 이어 받는 상태(`PERF-VIEW-007`·`PERF-WISH-004`). 없으면 `더 보기`를 그리지 않는다. */
  more?: { hasNext: boolean; loading: boolean; error: Error | null; onLoadMore: () => void }
}) {
  // `오늘`·`어제`의 기준. 행마다 따로 읽으면 자정 근처에서 두 행이 서로 다른 날을 기준으로 삼는다.
  const [now] = useState(() => Date.now())
  if (loading) return <PerformanceRowListSkeleton count={4} message={loadingMessage} />
  if (error) return <ErrorState error={error} title="목록을 불러오지 못했어요." />
  if (items.length === 0) return <EmptyNote action={{ label: '공연 둘러보기', to: '/' }}>{emptyText}</EmptyNote>

  return (
    <div className="flex flex-col gap-6">
    <ul className="grid grid-cols-1 content-start gap-3 md:grid-cols-2">
      {items.map((item) => (
        <li key={item.id}>
          <PerformanceShelfRow
            item={item}
            now={now}
            wished={isWished(item.id)}
            onToggleWish={() => onToggleWish(item.id, !isWished(item.id))}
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
