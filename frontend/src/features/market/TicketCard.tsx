import { ClockIcon, ShieldIcon } from '../../AppShell/icons'
import { discountPct, won, type Ticket } from '../../data/mockData'
import { useStore } from '../../data/store'
import TicketStub from './TicketStub'

export default function TicketCard({ ticket }: { ticket: Ticket }) {
  const { reverseListings, wishlist, toggleWishlist } = useStore()
  // 다음 인하가는 역경매 매물이 갖는다 — 카드가 따로 계산하지 않는다.
  const nextPrice = ticket.dutch
    ? reverseListings.find((r) => r.ticketId === ticket.id)?.nextPrice
    : undefined

  return (
    <TicketStub
      to={`/tickets/${ticket.id}`}
      poster={ticket.poster}
      title={ticket.title}
      wished={wishlist.some((w) => w.ticketId === ticket.id)}
      onToggleWish={() => toggleWishlist(ticket.id)}
      desktopVertical
    >
      {/* 원본 `.meta` — 모바일에서는 정보 블록 맨 아래, 데스크톱에서는 제목 위. */}
      <div className="order-last mt-1.5 flex flex-wrap items-center gap-1.5 md:order-none md:mt-0">
        {/* 원본 `.badge`는 `#shield`(체크가 들어간 방패) 글리프를 문구 앞에 단다. */}
        <span className="inline-flex items-center gap-1 rounded-sm border border-green-line bg-green-soft px-1.5 py-0.5 text-[11px] font-extrabold text-green-deep">
          <ShieldIcon className="size-3" />
          안전결제
        </span>
        {ticket.urgent && (
          <span className="rounded-sm bg-orange-soft px-1.5 py-0.5 text-[11px] font-extrabold text-ink">
            마감임박
          </span>
        )}
        {ticket.dutch && (
          <span className="inline-flex items-center gap-1 rounded-sm bg-orange-soft px-1.5 py-0.5 text-[11px] font-extrabold text-ink">
            <ClockIcon className="size-3" />
            실시간 인하 중
          </span>
        )}
        <span className="text-[11px] text-ink-secondary">{ticket.delivery}</span>
      </div>
      <div>
        <h3 className="text-[15px] font-extrabold tracking-[-0.02em] text-ink">
          {ticket.title}
        </h3>
        {/* 원본 `.showtime` / `.cast` / `.seat` — 날짜 · 캐스팅 · 좌석 3줄이다. */}
        <p className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-ink-secondary">
          {ticket.dateLabel}
          <span className="font-extrabold tabular-nums">{ticket.dday}</span>
        </p>
        <p className="mt-1 truncate text-[11px] font-semibold text-ink-secondary">
          {ticket.casting}
        </p>
        <p className="mt-1 text-[11px] font-semibold text-ink-secondary">
          {ticket.seatGrade} {ticket.seatDetail} ·{' '}
          <span className="font-bold text-ink">{ticket.quantityLabel}</span>
        </p>
      </div>
      {/* 원본 `.price-row` — 한 줄에 흐른다. 역경매 매물만 `현재가` 접두를 단다.
          가격 줄만 하트 열(22px + 14px 간격)까지 뻗는다: 하트는 카드 상단 44px에만 있어
          이 높이에서는 그 열이 비어 있고, 390px에서 한 줄을 유지하려면 그 폭이 필요하다. */}
      <div className="-mr-9 mt-1.5 flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 md:mr-0">
        {ticket.dutch && (
          <span className="text-[11px] font-bold text-ink-secondary">현재가</span>
        )}
        <span className="text-[17px] font-black tracking-[-0.03em] text-ink tabular-nums">
          {won(ticket.price)}
        </span>
        <span className="text-[11px] font-semibold text-ink-secondary tabular-nums">
          정가 {won(ticket.listPrice)}
        </span>
        <span className="text-[11px] font-extrabold text-green-deep tabular-nums">
          -{discountPct(ticket.listPrice, ticket.price)}%
        </span>
      </div>
      {nextPrice !== undefined && (
        <p className="order-last mt-1 text-[11px] font-extrabold text-green-deep md:order-none">
          ↓ 공연까지 자동 인하 · 다음 {won(nextPrice)}
        </p>
      )}
    </TicketStub>
  )
}
