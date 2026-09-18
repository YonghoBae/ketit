import { performanceTitle } from './performanceTitle'
import { useState } from 'react'
import { Link } from 'react-router'
import { won, type Ticket } from '../../data/mockData'

type Category = '' | Ticket['category']
type RankedTicket = { ticket: Ticket; movement: number }

const movementById: Record<string, number> = { jekyll: 2, laughs: 0, day6: -1, deathnote: 1, iu: -2 }
const categoryOptions: { value: Category; label: string }[] = [{ value: '', label: '전체' }, { value: '콘서트', label: '콘서트' }, { value: '뮤지컬', label: '뮤지컬' }]

function movementLabel(value: number) {
  if (value === 0) return '순위 유지'
  return value > 0 ? `${value}계단 상승` : `${Math.abs(value)}계단 하락`
}

export default function PopularChart({ tickets }: { tickets: Ticket[] }) {
  const [category, setCategory] = useState<Category>('')
  const ranked: RankedTicket[] = tickets.filter((ticket) => !category || ticket.category === category).slice(0, 5).map((ticket) => ({ ticket, movement: movementById[ticket.id] ?? 0 }))

  return <section aria-labelledby="popular-chart-heading" className="grid gap-3 rounded-lg bg-ink p-4 text-white sm:p-6">
    <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 id="popular-chart-heading" className="text-xl font-extrabold">실시간 인기차트</h2><p className="mt-1 text-xs text-white/70">지금 KETIT에서 관심이 모이는 공연이에요.</p></div><div role="group" aria-label="인기차트 장르" className="flex gap-1 rounded-md bg-white/10 p-1">{categoryOptions.map((option) => <button key={option.label} type="button" aria-label={`인기차트 ${option.label}`} aria-pressed={category === option.value} onClick={() => setCategory(option.value)} className={`min-h-9 rounded-sm px-3 text-xs font-bold transition-colors active:translate-y-px ${category === option.value ? 'bg-white text-ink' : 'text-white hover:bg-white/10'}`}>{option.label}</button>)}</div></div>
    <ol className="grid gap-1">{ranked.map(({ ticket, movement }, index) => <li key={ticket.id}><Link to={`/tickets/${ticket.id}`} className="group grid grid-cols-[2rem_2.75rem_minmax(0,1fr)_auto] items-center gap-3 rounded-md px-2 py-2 transition-colors hover:bg-white/10 focus-visible:bg-white/10 sm:grid-cols-[2.5rem_3.25rem_minmax(0,1fr)_auto]">
      <strong className="text-center text-xl tabular-nums">{index + 1}</strong>
      <img src={ticket.poster} alt="" width={52} height={68} className="aspect-[3/4] w-full rounded-sm object-cover" />
      <span className="min-w-0"><span className="block truncate text-sm font-bold sm:text-base">{performanceTitle(ticket.title, ticket.venue)}</span><span className="mt-0.5 block truncate text-xs text-white/65">{ticket.venue}</span></span>
      <span className="text-right"><span className="block text-sm font-bold tabular-nums">{won(ticket.price)}부터</span><span className={`mt-0.5 block text-xs ${movement > 0 ? 'text-green' : 'text-white/60'}`}>{movementLabel(movement)}</span></span>
    </Link></li>)}</ol>
  </section>
}
