import { Link } from 'react-router'
import { won, type Ticket } from '../../data/mockData'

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
        className="aspect-[8/11] w-[84px] shrink-0 rounded-sm object-cover md:w-full"
      />
      {/* md:contents hands the four blocks back to the card's own flex column, so
          the desktop layout is byte-for-byte what it was before the mobile row. */}
      <div className="flex min-w-0 flex-1 flex-col gap-1 md:contents">
        <div className="flex flex-wrap items-center gap-1.5">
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
            정가 {won(ticket.listPrice)} <span className="text-green-deep">-{ticket.discountPct}%</span>
          </p>
          <p className="mt-1 text-xs text-ink-secondary">{ticket.delivery}</p>
        </div>
      </div>
    </Link>
  )
}
