import { useEffect, useState } from 'react'
import { catalogApi } from '../../api/catalog'
import type { ListingSummary, PerformanceDetail } from '../../api/types'
import { ErrorState, LoadingState } from '../common/AsyncState'
import { EmptyNote } from '../my/ui'
import ApiListingCard from './ApiListingCard'

/**
 * PERF-BROWSE-002: 공연 상세가 여는 그 공연의 매물 목록.
 *
 * 선별·정렬은 서버가 매물 검색과 같은 술어로 한다 — 낮은가격순이고 더치는 조회 시각 기준
 * 계산가로 줄을 선다(`SRCH-FLT-002`·`SRCH-FLT-003`). 여기서 다시 정렬하지 않는다.
 */
export default function PerformanceListings({
  performance,
  sessionId,
}: {
  performance: PerformanceDetail
  sessionId: number | null
}) {
  const [items, setItems] = useState<ListingSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<Error | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    let active = true

    const load = async () => {
      setLoading(true)
      setError(null)
      try {
        const page = await catalogApi.performanceListings(
          performance.id,
          { sessionId: sessionId ?? undefined, limit: 40 },
          controller.signal,
        )
        if (active) {
          setItems(page.items)
          setLoading(false)
        }
      } catch (cause) {
        if (!active || controller.signal.aborted) return
        setError(cause instanceof Error ? cause : new Error('매물을 불러오지 못했습니다.'))
        setLoading(false)
      }
    }

    void load()
    return () => {
      active = false
      controller.abort()
    }
  }, [performance.id, sessionId])

  return (
    <section aria-labelledby="performance-listings-title" className="flex flex-col gap-3">
      <div className="flex items-end justify-between gap-3">
        <h3 id="performance-listings-title" className="text-base font-extrabold text-ink">
          {sessionId === null ? '이 공연의 매물' : '이 회차의 매물'}
        </h3>
        {!loading && !error && (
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
          action={{ label: '자동구매 걸기', to: `/agents/new?performance=${performance.id}` }}
        >
          지금 살 수 있는 매물이 없어요
        </EmptyNote>
      ) : (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
          {items.map((item) => (
            <ApiListingCard key={item.listingId} item={{ ...item, performance }} withinPerformance />
          ))}
        </div>
      )}
    </section>
  )
}
