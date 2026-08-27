import { useSearchParams } from 'react-router'
import { searchTickets } from '../data/mockData'
import { useStore } from '../data/store'
import TicketCard from '../features/market/TicketCard'

const categories = ['전체', '콘서트', '뮤지컬'] as const

export default function MarketPage() {
  const { tickets } = useStore()
  const [params, setParams] = useSearchParams()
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
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-bold text-ink">마켓</h1>
      <label className="flex flex-col gap-1.5">
        <span className="sr-only">공연 검색</span>
        <input
          type="search"
          value={q}
          onChange={(e) => setParams(next({ q: e.target.value }), { replace: true })}
          placeholder="공연명을 검색하세요"
          aria-label="공연 검색"
          className="min-h-[44px] rounded-md border border-line bg-surface px-4 text-base text-ink placeholder:text-ink-secondary focus:border-green focus:outline-none"
        />
      </label>
      <div className="flex flex-wrap gap-2" role="group" aria-label="카테고리">
        {categories.map((c) => {
          const value = c === '전체' ? '' : c
          const active = value === category
          return (
            <button
              key={c}
              type="button"
              aria-pressed={active}
              onClick={() => setParams(next({ category: value }), { replace: true })}
              className={`flex min-h-[44px] items-center gap-1 rounded-pill border px-4 text-sm ${
                active
                  ? 'border-green-deep bg-green-soft font-bold text-green-deep'
                  : 'border-line bg-surface font-semibold text-ink-secondary'
              }`}
            >
              {active && <span aria-hidden="true">✓</span>}
              {c}
            </button>
          )
        })}
      </div>
      <p className="text-sm text-ink-secondary">모든 매물이 정가 이하 · 수수료 포함</p>
      {results.length === 0 ? (
        <p className="rounded-md bg-surface p-8 text-center text-sm text-ink-secondary">
          조건에 맞는 매물이 없어요.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {results.map((ticket) => (
            <TicketCard key={ticket.id} ticket={ticket} />
          ))}
        </div>
      )}
    </div>
  )
}
