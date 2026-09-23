import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { catalogApi, type PopularPerformances } from '../../api/catalog'
import { USE_REAL_API } from '../../config/runtime'
import { recentSearchLabel } from './recentSearchLabel'

const previewPopular: PopularPerformances = {
  windowHours: 24,
  items: ['아이유 콘서트', '지킬앤하이드', '데이식스', '위키드', '부산 록 페스티벌'].map((title, index) => ({
    performanceId: index + 1,
    title,
    genre: null,
    venueName: null,
    posterUrl: null,
    startsOn: '2026-12-01',
    endsOn: '2026-12-01',
    viewerCount: 5 - index,
    listingCount: 1,
    dutchListingCount: 0,
    lowestNormalPrice: null,
    lowestUnitPrice: 0,
  })),
}
const quickLinks = [
  { label: '오늘 마감', to: '/?lastcall=today' },
  { label: '이번 주 공연', to: '/?lastcall=week' },
  { label: '뮤지컬', query: '뮤지컬' },
  { label: '콘서트', query: '콘서트' },
]

export default function SearchDiscovery({
  recent,
  onSearch,
  onRemove,
  onClear,
}: {
  recent: string[]
  onSearch: (query: string) => void
  onRemove: (query: string) => void
  onClear: () => void
}) {
  const [popular, setPopular] = useState<PopularPerformances | null>(USE_REAL_API ? null : previewPopular)
  const [popularFailed, setPopularFailed] = useState(false)

  useEffect(() => {
    if (!USE_REAL_API) return
    const controller = new AbortController()
    catalogApi.popularPerformances({ limit: 5 }, controller.signal)
      .then(setPopular)
      .catch(() => { if (!controller.signal.aborted) setPopularFailed(true) })
    return () => controller.abort()
  }, [])

  return (
    <div className="grid gap-7 py-2">
      {recent.length > 0 && (
        <section aria-labelledby="recent-searches">
          <div className="flex items-center justify-between">
            <h2 id="recent-searches" className="text-base font-extrabold text-ink">최근 검색어</h2>
            <button type="button" onClick={onClear} className="min-h-11 px-2 text-xs font-semibold text-ink-secondary">전체 삭제</button>
          </div>
          <ul className="mt-2 flex min-w-0 max-w-full flex-wrap gap-2">
            {recent.map((query) => (
              <li key={query} className="flex min-h-11 min-w-0 max-w-full items-center rounded-pill border border-line bg-surface pl-4 pr-1">
                <button type="button" title={query} onClick={() => onSearch(query)} className="min-w-0 flex-1 truncate text-left text-sm font-semibold text-ink">{recentSearchLabel(query)}</button>
                <button type="button" onClick={() => onRemove(query)} aria-label={`${query} 최근 검색어 삭제`} className="grid size-9 shrink-0 place-items-center text-ink-secondary">×</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="popular-searches">
        <div className="flex items-baseline gap-2">
          <h2 id="popular-searches" className="text-base font-extrabold text-ink">많이 본 공연</h2>
          <span className="text-xs text-ink-secondary">{popular ? `최근 ${popular.windowHours}시간 조회 기준` : '불러오는 중'}</span>
        </div>
        {popularFailed ? (
          <p role="status" className="mt-3 text-sm text-ink-secondary">인기 공연을 불러오지 못했어요.</p>
        ) : (
          <ol className="mt-3 grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2" aria-busy={!popular}>
          {(popular?.items ?? []).map((item, index) => (
            <li key={item.performanceId}>
              <button type="button" onClick={() => onSearch(item.title)} className="flex min-h-11 w-full items-center gap-3 border-b border-line-subtle text-left text-sm font-semibold text-ink">
                <span className="w-4 tabular-nums font-extrabold text-brand-green">{index + 1}</span>{item.title}
              </button>
            </li>
          ))}
          </ol>
        )}
      </section>

      <section aria-labelledby="quick-searches">
        <h2 id="quick-searches" className="text-base font-extrabold text-ink">빠르게 둘러보기</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {quickLinks.map((item) => item.query ? (
            <button key={item.label} type="button" onClick={() => onSearch(item.query!)} className="min-h-11 rounded-pill border border-line bg-surface px-4 text-sm font-semibold text-ink">{item.label}</button>
          ) : (
            <Link key={item.label} to={item.to!} className="inline-flex min-h-11 items-center rounded-pill border border-line bg-surface px-4 text-sm font-semibold text-ink">{item.label}</Link>
          ))}
        </div>
      </section>
    </div>
  )
}
