import { useSearchParams } from 'react-router'
import { searchTickets } from '../data/mockData'
import { useStore } from '../data/store'
import TicketCard from '../features/market/TicketCard'

export default function MarketPage() {
  const { tickets } = useStore()
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const results = searchTickets(tickets, q)

  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-bold text-ink">마켓</h1>
      <label className="flex flex-col gap-1.5">
        <span className="sr-only">공연 검색</span>
        <input
          type="search"
          value={q}
          onChange={(e) =>
            setParams(e.target.value ? { q: e.target.value } : {}, { replace: true })
          }
          placeholder="공연명을 검색하세요"
          aria-label="공연 검색"
          className="min-h-[44px] rounded-md border border-line bg-surface px-4 text-base text-ink placeholder:text-muted2 focus:border-green focus:outline-none"
        />
      </label>
      <p className="text-sm text-muted">모든 매물이 정가 이하 · 수수료 포함</p>
      {results.length === 0 ? (
        <p className="rounded-md bg-surface p-8 text-center text-sm text-muted">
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
