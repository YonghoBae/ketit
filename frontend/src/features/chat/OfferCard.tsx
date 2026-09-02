import { Link } from 'react-router'
import Bubble from './Bubble'
import {
  discountPct,
  won,
  type PriceOffer,
  type Ticket,
} from '../../data/mockData'

/** 원본 chat-room `가격제안 카드` (내가 보낸 제안). */
export function OfferSent({
  offer,
  ticket,
  onAccept,
}: {
  offer: PriceOffer
  ticket: Ticket
  onAccept: () => void
}) {
  return (
    <Bubble from="me" className="border border-green-line bg-surface text-ink">
      <span className="block text-xs font-bold text-green-deep">⚡ 가격제안을 보냈어요</span>
      <strong className="mt-1 block text-base font-bold text-ink">
        {won(offer.pricePerTicket)} / 매
      </strong>
      <p className="mt-1 text-xs text-ink-secondary">
        정가({won(ticket.listPrice)}) 대비 {discountPct(ticket.listPrice, offer.pricePerTicket)}% 할인
        제안 (수락 시 {offer.reserveWindowLabel}간 단독 예약)
      </p>
      {/* 원본은 제안 번호 한 줄뿐이다 — 상태 pill을 새로 만들지 않는다. */}
      <p className="mt-2 text-xs text-ink-secondary">제안 번호: {offer.id}</p>
      {offer.status === 'PENDING' && (
        <>
          <button
            type="button"
            onClick={onAccept}
            className="mt-2 min-h-[44px] w-full rounded-sm bg-soft px-3 text-sm font-bold text-ink"
          >
            판매자 수락 응답 반영
          </button>
          <p className="mt-1 text-xs text-ink-secondary">
            프로토타입에는 판매자 세션이 없어 수락 응답을 이 화면에서 대신 반영합니다.
          </p>
        </>
      )}
    </Bubble>
  )
}

/** 원본 chat-room `판매자 수락 응답 카드`. */
export function OfferAccepted({ offer, ticket }: { offer: PriceOffer; ticket: Ticket }) {
  return (
    <Bubble from="peer">
      <span className="block text-xs font-bold text-green-deep">🎉 가격제안이 수락되었습니다!</span>
      <strong className="mt-1 block font-bold text-ink">
        {won(offer.pricePerTicket)}에 구매하실 수 있도록 {offer.reserveWindowLabel}간 매물이
        예약되었습니다.
      </strong>
      <p className="mt-1.5 text-xs text-ink-secondary">
        예약 시간 내에 결제하지 않으면 예약이 자동 취소되고 다른 구매자에게 공개됩니다.
      </p>
      {/* 원본은 말풍선 안에 초록 카드를 또 넣고 초록 채움 버튼을 달았다 —
          「카드 안 카드 금지」와 「채움은 ink」가 이기므로 구분선으로 평탄화한다. */}
      <div className="mt-3 border-t border-line-subtle pt-3">
        <strong className="block text-xs font-bold text-green-deep">
          제안가 안전결제 ({won(offer.pricePerTicket)})
        </strong>
        <p className="mt-0.5 text-xs text-ink-secondary">수수료 0원 · 전액 에스크로 보호</p>
        <Link
          to={`/checkout/${ticket.id}`}
          className="mt-2.5 flex min-h-[44px] items-center justify-center rounded-sm bg-ink px-3 text-sm font-bold text-surface"
        >
          {won(offer.pricePerTicket)} 결제 진행하기
        </Link>
      </div>
    </Bubble>
  )
}
