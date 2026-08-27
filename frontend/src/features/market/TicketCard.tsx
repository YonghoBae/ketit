import { Link } from 'react-router'
import { discountPct, won, type Ticket } from '../../data/mockData'

export default function TicketCard({ ticket }: { ticket: Ticket }) {
  return (
    <Link
      to={`/tickets/${ticket.id}`}
      className="flex gap-3 rounded-md bg-surface p-3 shadow-sm transition-shadow hover:shadow-md md:flex-col md:p-4"
    >
      <img
        src={ticket.poster}
        alt=""
        width={320}
        height={440}
        className="aspect-[2/3] w-20 shrink-0 self-start rounded-sm object-cover md:aspect-[8/11] md:w-full md:self-auto"
      />
      {/* md:contents hands the three blocks back to the card's own flex column, so
          the desktop layout is byte-for-byte what it was before the mobile row.
          On mobile the badge row is re-ordered to the bottom and carries the
          delivery method beside 안전결제, matching the original card. */}
      <div className="flex min-w-0 flex-1 flex-col gap-1 md:contents">
        <div className="order-last flex flex-wrap items-center gap-1.5 md:order-none">
          {ticket.urgent && (
            <span className="rounded-pill bg-orange-soft px-2 py-0.5 text-xs font-semibold text-ink">
              마감임박
            </span>
          )}
          {ticket.dutch && (
            <span className="rounded-pill bg-orange-soft px-2 py-0.5 text-xs font-semibold text-ink">
              실시간 인하 중
            </span>
          )}
          <span className="rounded-pill bg-green-soft px-2 py-0.5 text-xs font-semibold text-green-deep">
            안전결제
          </span>
          <span className="text-xs text-ink-secondary md:hidden">{ticket.delivery}</span>
        </div>
        <div>
          <h3 className="text-sm font-bold text-ink md:text-base">{ticket.title}</h3>
          <p className="mt-0.5 text-xs text-ink-secondary md:text-sm">
            {ticket.dateLabel} · {ticket.dday}
          </p>
          <p className="mt-0.5 text-xs text-ink-secondary md:text-sm">
            {ticket.seatGrade} {ticket.seatDetail} · {ticket.quantityLabel}
          </p>
        </div>
        <div className="mt-auto">
          <p className="text-base font-bold text-ink md:text-lg">{won(ticket.price)}</p>
          <p className="text-xs text-ink-secondary">
            정가 {won(ticket.listPrice)} <span className="text-green-deep">-{discountPct(ticket.listPrice, ticket.price)}%</span>
          </p>
          <p className="mt-1 hidden text-xs text-ink-secondary md:block">{ticket.delivery}</p>
        </div>
      </div>
    </Link>
  )
}
