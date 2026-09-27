import type { PerformanceDetail } from '../../api/types'
import { ErrorState, LoadingState } from '../common/AsyncState'
import Button from '../common/Button'
import { EmptyNote } from '../my/ui'
import ApiListingCard from './ApiListingCard'
import type { PerformanceListingsState } from './usePerformanceListings'

/**
 * PERF-BROWSE-002: 공연 상세가 여는 그 공연의 매물 목록.
 *
 * 선별·정렬은 서버가 매물 검색과 같은 술어로 한다 — 낮은가격순이고 더치는 조회 시각 기준
 * 계산가로 줄을 선다(`SRCH-FLT-002`·`SRCH-FLT-003`). 여기서 다시 정렬하지 않는다. 회차·좌석
 * 등급도 서버가 좁힌다 — 화면에서 거르면 뒤 페이지의 매물이 빠진다.
 *
 * 건수는 끝까지 받았을 때만 적는다. 다음 페이지가 남아 있을 때 받은 수를 적으면 그게 전부로 읽힌다.
 */
export default function PerformanceListings({
  performance,
  sessionId,
  seatGrade,
  listings,
}: {
  performance: PerformanceDetail
  sessionId: number | null
  seatGrade: string | null
  listings: PerformanceListingsState
}) {
  const { items, loading, error, hasNext, more } = listings
  const scope = sessionId === null ? '이 공연의' : '이 회차의'
  const title = seatGrade === null ? `${scope} 매물` : sessionId === null ? `${seatGrade} 매물` : `${scope} ${seatGrade} 매물`
  const agentHref = `/agents/new?performance=${performance.id}${seatGrade === null ? '' : `&seatGrade=${encodeURIComponent(seatGrade)}`}`

  return (
    <section aria-labelledby="performance-listings-title" className="flex flex-col gap-3">
      <div className="flex items-end justify-between gap-3">
        <h3 id="performance-listings-title" className="text-base font-extrabold text-ink">{title}</h3>
        {!loading && !error && !hasNext && (
          <span className="shrink-0 text-xs font-bold text-ink-secondary">{items.length}건</span>
        )}
      </div>
      {loading ? (
        <LoadingState message="매물을 불러오는 중이에요." />
      ) : error ? (
        <ErrorState error={error} title="매물을 불러오지 못했어요." />
      ) : items.length === 0 ? (
        <EmptyNote
          hint="조건을 걸어두면 매물이 등록되는 즉시 알려드려요."
          action={{ label: '자동구매 걸기', to: agentHref }}
        >
          {seatGrade === null ? '지금 살 수 있는 매물이 없어요' : '이 조건의 매물이 없어요'}
        </EmptyNote>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            {items.map((item) => (
              <ApiListingCard key={item.listingId} item={{ ...item, performance }} withinPerformance />
            ))}
          </div>
          {more.error
            ? <ErrorState error={more.error} title="다음 매물을 불러오지 못했어요."
                action={<Button variant="secondary" onClick={more.loadMore}>다시 시도</Button>} />
            : hasNext && <Button variant="secondary" busy={more.loading} onClick={more.loadMore}>더 보기</Button>}
        </>
      )}
    </section>
  )
}
