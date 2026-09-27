import type { Ticket } from '../../data/mockData'
import { performanceTitle } from './performanceTitle'
import PopularHero from './PopularHero'

function startsAt(label: string) {
  const match = label.match(/^(\d{1,2})\/(\d{1,2}).*?(\d{1,2}):(\d{2})/)
  return match ? new Date(2026, Number(match[1]) - 1, Number(match[2]), Number(match[3]), Number(match[4])).getTime() : Number.MAX_SAFE_INTEGER
}

export default function LastcallHero({ tickets }: { tickets: Ticket[] }) {
  const seen = new Set<string>()
  const items = [...tickets]
    .sort((a, b) => startsAt(a.dateLabel) - startsAt(b.dateLabel))
    .filter((ticket) => {
      if (seen.has(ticket.title)) return false
      seen.add(ticket.title)
      return true
    })
    .slice(0, 5)
    .map((ticket) => ({
      id: ticket.id,
      title: performanceTitle(ticket.title, ticket.venue),
      venueName: ticket.venue,
      posterUrl: ticket.poster,
      periodLabel: ticket.dateLabel,
      lowestUnitPrice: ticket.price,
    }))

  return <PopularHero items={items} heading="임박 공연" itemLabel="임박 공연" moreTo="/lastcall" emptyText="지금 임박 공연이 없어요" />
}
