import { useEffect, useRef } from 'react'
import { useLocation, useSearchParams } from 'react-router'
import { searchTickets } from '../data/mockData'
import { useStore } from '../data/store'
import TicketCard from '../features/market/TicketCard'
import UrgentStrip from '../features/market/UrgentStrip'

const categories = ['전체', '콘서트', '뮤지컬'] as const

export default function MarketPage() {
  const { tickets } = useStore()
  const [params, setParams] = useSearchParams()
  const isSearchRoute = useLocation().pathname === '/search'
  const searchRef = useRef<HTMLInputElement>(null)
  // autoFocus is mount-only, and navigating / -> /search reuses this same
  // MarketPage instance, so focus has to be driven off the route instead.
  useEffect(() => {
    if (isSearchRoute) searchRef.current?.focus()
  }, [isSearchRoute])
  const q = params.get('q') ?? ''
  const category = params.get('category') ?? ''
  const results = searchTickets(tickets, q).filter(
    (t) => !category || t.category === category,
  )

  const next = (patch: Record<string, string>) => {
    const merged = { ...(q ? { q } : {}), ...(category ? { category } : {}), ...patch }
    return Object.fromEntries(Object.entries(merged).filter(([, v]) => v))
  }

  return (
    <div className="flex flex-col gap-4 md:gap-5">
      <h1 className="sr-only text-2xl font-bold text-ink md:not-sr-only">
        {isSearchRoute ? '검색' : '마켓'}
      </h1>
      <label className="flex flex-col gap-1.5">
        <span className="sr-only">공연 검색</span>
        <input
          ref={searchRef}
          type="search"
          value={q}
          onChange={(e) => setParams(next({ q: e.target.value }), { replace: true })}
          placeholder="공연명을 검색하세요"
          aria-label="공연 검색"
          className="min-h-[44px] rounded-md border border-line bg-surface px-4 text-base text-ink placeholder:text-ink-secondary focus:border-green focus:outline-none"
        />
      </label>
      <div
        className="flex gap-1 rounded-pill border border-line bg-soft p-1"
        role="group"
        aria-label="카테고리"
      >
        {categories.map((c) => {
          const value = c === '전체' ? '' : c
          const active = value === category
          return (
            <button
              key={c}
              type="button"
              aria-pressed={active}
              onClick={() => setParams(next({ category: value }), { replace: true })}
              className={`min-h-[44px] flex-1 rounded-pill text-sm ${
                active
                  ? 'bg-surface font-bold text-ink shadow-sm'
                  : 'font-semibold text-ink-secondary'
              }`}
            >
              {c}
            </button>
          )
        })}
      </div>
      {!isSearchRoute && (
        <div className="flex items-center gap-3 rounded-md border border-green-line bg-green-soft p-4">
          <div>
            <p className="text-sm font-extrabold text-green-deep">
              모든 매물이 정가 이하 · 수수료 포함
            </p>
            <p className="mt-1 text-xs text-ink">
              구입가격 증빙을 확인한 매물만 등록돼요. 결제 총액이 정가를 넘지 않아요.
            </p>
          </div>
          <svg
            viewBox="0 0 24 24"
            width={28}
            height={28}
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className="ml-auto shrink-0 text-green-deep"
          >
            <path d="M12 3l7 3v6c0 4.4-3 7.7-7 9-4-1.3-7-4.6-7-9V6l7-3z" />
            <path d="M9 12l2 2 4-4" />
          </svg>
        </div>
      )}
      {!isSearchRoute && <UrgentStrip />}
      <section aria-labelledby="listings-heading" className="flex flex-col gap-3">
        <h2 id="listings-heading" className="text-sm font-extrabold text-ink">
          {isSearchRoute ? `검색 결과 ${results.length}건` : '공연 임박 매물'}
        </h2>
        {results.length === 0 ? (
          <p className="rounded-md bg-surface p-8 text-center text-sm text-ink-secondary">
            {isSearchRoute && q
              ? `'${q}' 검색 결과가 없어요.`
              : '조건에 맞는 매물이 없어요.'}
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {results.map((ticket) => (
              <TicketCard key={ticket.id} ticket={ticket} />
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
