import { useSearchParams } from 'react-router'
import { searchTickets, urgentById } from '../data/mockData'
import { useStore } from '../data/store'
import { EmptyNote } from '../features/my/ui'
import CategoryTabs from '../features/market/CategoryTabs'
import SearchField from '../features/market/SearchField'
import TicketCard from '../features/market/TicketCard'
import ApiListingCard from '../features/market/ApiListingCard'
import PopularChart from '../features/market/PopularChart'
import { useListingSearch } from '../api/useListingSearch'
import { USE_REAL_API } from '../config/runtime'
import { ErrorState, LoadingState } from '../features/common/AsyncState'
import HomeDutchSection from '../features/home-dutch/HomeDutchSection'
import { homeDutchPreview, previewDetailPath } from '../features/home-dutch/preview'
import { loadHomeDutch } from '../api/homeDutch'

export default function MarketPage() {
  const { tickets } = useStore()
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const category = params.get('category') ?? ''
  const api = useListingSearch({ keyword: q || undefined, limit: 40 }, USE_REAL_API)
  const results = searchTickets(tickets, q)
    .filter((t) => !category || t.category === category)
    // 마감·인하 시각이 걸린 매물을 위로. 별도 `마감임박` 섹션을 없앤 자리를
    // 정렬이 대신한다. sort는 stable이라 나머지는 fixture 순서 그대로다.
    .sort((a, b) => Number(Boolean(urgentById[b.id])) - Number(Boolean(urgentById[a.id])))

  const next = (patch: Record<string, string>) => {
    const merged = { ...(q ? { q } : {}), ...(category ? { category } : {}), ...patch }
    return Object.fromEntries(Object.entries(merged).filter(([, v]) => v))
  }

  return (
    <div className="flex flex-col gap-4 md:gap-5">
      <h1 className="sr-only text-2xl font-bold text-ink md:not-sr-only">마켓</h1>
      <SearchField
        value={q}
        onChange={(v) => setParams(next({ q: v }), { replace: true })}
        placeholder="공연명을 검색하세요"
      />
      <CategoryTabs
        value={category}
        onChange={(v) => setParams(next({ category: v }), { replace: true })}
      />
      {/* 원본은 제목 + 설명 3줄이었다. 매번 읽을 문장이 아니라 한 줄로 줄이고,
          비워낸 높이를 매물에 준다. */}
      <div className="flex items-center gap-2 rounded-md border border-green-line bg-green-soft px-3 py-2.5">
        <svg
          viewBox="0 0 24 24"
          width={18}
          height={18}
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className="shrink-0 text-green-deep"
        >
          <path d="M12 3l7 3v6c0 4.4-3 7.7-7 9-4-1.3-7-4.6-7-9V6l7-3z" />
          <path d="M9 12l2 2 4-4" />
        </svg>
        <p className="text-xs font-bold text-green-deep">
          모든 매물이 정가 이하 · 중개 수수료 0원
        </p>
      </div>
      {!USE_REAL_API && !q && !category && <PopularChart tickets={tickets} />}
      <section aria-labelledby="listings-heading" className="flex flex-col gap-3">
        <h2 id="listings-heading" className="text-base font-extrabold text-ink">
          지금 거래 가능한 매물
        </h2>
        {USE_REAL_API && api.loading ? (
          <LoadingState message="매물을 불러오는 중이에요." />
        ) : USE_REAL_API && api.error ? (
          <ErrorState error={api.error} title="매물을 불러오지 못했어요." />
        ) : USE_REAL_API && api.items.length > 0 ? (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {api.items
              .filter((item) => !category || item.performance.genre === category)
              .map((item) => <ApiListingCard key={item.listingId} item={item} />)}
          </div>
        ) : results.length === 0 || USE_REAL_API ? (
          <EmptyNote
            hint="조건을 걸어두면 매물이 등록되는 즉시 알려드려요."
            action={{ label: '예약구매 걸기', to: '/agents/new' }}
          >
            조건에 맞는 매물이 없어요
          </EmptyNote>
        ) : (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {results.map((ticket) => (
              <TicketCard key={ticket.id} ticket={ticket} />
            ))}
          </div>
        )}
      </section>
      {!q && !category && <HomeDutchSection load={USE_REAL_API ? loadHomeDutch : homeDutchPreview} preview={!USE_REAL_API} detailPath={USE_REAL_API ? undefined : previewDetailPath} />}
    </div>
  )
}
