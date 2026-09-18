import { Link } from 'react-router'
import { discountPct, urgentById, won, type Ticket } from '../../data/mockData'
import TicketTear from './TicketTear'

export default function TicketCard({ ticket }: { ticket: Ticket }) {
  const clock = urgentById[ticket.id]

  return (
    <Link
      to={`/tickets/${ticket.id}`}
      className="flex gap-3 rounded-md bg-surface p-3 transition-transform hover:-translate-y-0.5 md:flex-col md:p-4"
    >
      <img
        src={ticket.poster}
        alt=""
        width={320}
        height={440}
        className="-my-3 -ml-3 w-24 shrink-0 self-stretch rounded-l-md object-cover md:m-0 md:aspect-[2/3] md:w-full md:self-auto md:rounded-sm"
      />

      <TicketTear className="md:-mx-4 md:my-0 md:h-px md:w-auto md:self-auto md:bg-[repeating-linear-gradient(to_right,var(--color-muted2)_0_3px,transparent_3px_9px)]" />
      {/* md:contents hands the three blocks back to the card's own flex column, so
          the desktop layout is byte-for-byte what it was before the mobile row.
          On mobile the badge row is re-ordered to the bottom and carries the
          delivery method beside the 마감·인하 시각 badge. */}
      <div className="flex min-w-0 flex-1 flex-col gap-1 md:contents">
        <div className="order-last flex flex-wrap items-center gap-1.5 md:order-none">
          {/* `마감임박`/`실시간 인하 중`이라는 말 대신 실제 시각을 넣는다.
              값이 없는 매물은 종전 문구로 떨어진다. */}
          {(ticket.urgent || ticket.dutch) && (
            <span className="rounded-pill bg-orange-soft px-2 py-0.5 text-xs font-semibold text-ink tabular-nums">
              {clock
                ? `${clock.deadline ? '마감' : '인하까지'} ${clock.value}`
                : ticket.urgent
                  ? '마감임박'
                  : '실시간 인하 중'}
            </span>
          )}
          {/* `안전결제`는 전 매물 공통이라 카드마다 붙여도 정보량이 0이고,
              상단 배너가 이미 같은 약속을 말한다. 배송 표기만 남긴다. */}
          <span className="text-xs text-ink-secondary md:hidden">{ticket.delivery}</span>
        </div>
        <div>
          <h3 className="text-base font-bold text-ink">{ticket.title}</h3>
          <p className="mt-0.5 text-xs text-ink-secondary md:text-sm">
            {ticket.dateLabel} · {ticket.dday}
          </p>
          <p className="mt-0.5 text-xs text-ink-secondary md:text-sm">
            {ticket.seatGrade} {ticket.seatDetail} · {ticket.quantityLabel}
          </p>
        </div>
        <div className="mt-auto">
          <p className="text-lg font-bold text-ink">{won(ticket.price)}</p>
          <p className="text-xs text-ink-secondary">
            정가 {won(ticket.listPrice)} <span className="text-brand-green">-{discountPct(ticket.listPrice, ticket.price)}%</span>
          </p>
          <p className="mt-1 hidden text-xs text-ink-secondary md:block">{ticket.delivery}</p>
        </div>
      </div>
    </Link>
  )
}
