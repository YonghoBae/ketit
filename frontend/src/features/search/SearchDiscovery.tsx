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
const kstDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' })

/**
 * 빠른 탐색 칩. 임박 공연 두 칩은 `/lastcall`로 직접 간다 — 예전 `/?lastcall=today`는
 * `MarketEntry`의 리다이렉트 조건(`lastcall=1&view=calendar`)에 맞지 않아 홈에 머물렀다.
 *
 * `오늘 마감`은 **오늘 날짜를 명시한다.** `date`가 없으면 임박 공연 화면이 기본 날짜를 스스로
 * 고르는데, 그 규칙은 "오늘"이 아닐 수 있다(가장 가까운 공연일). 칩이 말하는 것은 오늘이므로
 * 오늘이 비어 있어도 오늘을 보여 준다. 날짜는 공연일과 같은 서울 기준이다.
 * `이번 주 공연`은 목록 보기다 — 목록 보기가 오늘부터 7일을 보여 주고, 달력 주 단위 범위는 없다.
 */
function quickLinks(now: Date) {
  return [
    { label: '오늘 마감', to: `/lastcall?view=calendar&date=${kstDate.format(now)}` },
    { label: '이번 주 공연', to: '/lastcall?view=list' },
    { label: '뮤지컬', query: '뮤지컬' },
    { label: '콘서트', query: '콘서트' },
  ]
}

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
          {quickLinks(new Date()).map((item) => item.query ? (
            <button key={item.label} type="button" onClick={() => onSearch(item.query!)} className="min-h-11 rounded-pill border border-line bg-surface px-4 text-sm font-semibold text-ink">{item.label}</button>
          ) : (
            <Link key={item.label} to={item.to!} className="inline-flex min-h-11 items-center rounded-pill border border-line bg-surface px-4 text-sm font-semibold text-ink">{item.label}</Link>
          ))}
        </div>
      </section>
    </div>
  )
}
