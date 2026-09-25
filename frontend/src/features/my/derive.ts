import type { OrderStatus, ReverseListing, Ticket, TicketRef } from '../../data/mockData'

/**
 * 관심 티켓·최근 본 티켓의 한 줄을 그리는 데 필요한 값.
 * 가격은 `TicketRef`가 아니라 자동인하(있으면) 또는 티켓에서 온다 —
 * 진실 원본을 둘로 만들지 않기 위한 것이다(Phase 0b 계약).
 */
export type RefCard = {
  ticket: Ticket
  price: number
  nextPrice?: number
  sub: string
  to: string
}

export function refCard(
  ref: TicketRef,
  tickets: Ticket[],
  reverseListings: ReverseListing[],
): RefCard | null {
  const ticket = tickets.find((t) => t.id === ref.ticketId)
  if (!ticket) return null
  const reverse = ref.reverseListingId
    ? reverseListings.find((r) => r.id === ref.reverseListingId)
    : undefined
  return {
    ticket,
    price: reverse ? reverse.currentPrice : ticket.price,
    nextPrice: reverse?.nextPrice,
    sub: `${ticket.dateLabel} · ${ticket.dday}`,
    to: reverse ? `/reverse/listings/${reverse.id}` : `/tickets/${ticket.id}`,
  }
}

/**
 * 구매 관리의 `진행 중`·`지난 거래`를 가르는 기준. 공연 시각이 아니라 주문 상태다 —
 * 공연 전에 취소·환불된 주문은 끝난 거래이고, 공연이 지난 분쟁·양도 대기 주문은 아직 진행 중이다.
 *
 * 끝난 상태는 ERD §3 order 상태 전이표에서 나가는 전이가 없는 셋뿐이다.
 * `REFUND_PENDING`은 환불이 실패하면 그대로 머물고, `DISPUTED`는 판정을 기다리므로 진행 중이다.
 */
const closedOrderStatuses: ReadonlySet<OrderStatus> = new Set(['CONFIRMED', 'CANCELLED', 'REFUNDED'])

export function isClosedOrder(status: OrderStatus): boolean {
  return closedOrderStatuses.has(status)
}
