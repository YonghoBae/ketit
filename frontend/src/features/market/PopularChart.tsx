import { performanceTitle } from './performanceTitle'
import type { Ticket } from '../../data/mockData'
import PopularHero from './PopularHero'

export default function PopularChart({ tickets }: { tickets: Ticket[] }) {
  const seen = new Set<string>()
  const items = tickets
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

  return <PopularHero items={items} description="지금 가장 많이 찾는 공연" />
}
