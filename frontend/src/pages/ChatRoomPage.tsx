import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { useBackBarTitle } from '../AppShell/backBarTitle'
import { won } from '../data/mockData'
import { useStore } from '../data/store'
import Bubble from '../features/chat/Bubble'
import ChatComposer from '../features/chat/ChatComposer'
import { OfferAccepted, OfferSent } from '../features/chat/OfferCard'

/**
 * 원본 chat-room (4212). 1:1 거래 채팅 + 가격제안.
 *
 * 제안가는 **정가를 넘을 수 없다** — "모든 매물이 정가 이하"가 플랫폼 핵심 규칙이라
 * 초과 입력은 제안을 만들지 않고 거절한다.
 */
export default function ChatRoomPage() {
  const { threadId } = useParams()
  const { chatThreads, chatMessages, priceOffers, getTicket, sendMessage, createPriceOffer, acceptPriceOffer } =
    useStore()

  const thread = chatThreads.find((t) => t.id === threadId)
  const ticket = thread ? getTicket(thread.ticketId) : undefined
  useBackBarTitle(thread?.peerName ?? null)

  const [offerOpen, setOfferOpen] = useState(false)
  const [offerPrice, setOfferPrice] = useState('')
  const [offerError, setOfferError] = useState('')

  if (!thread || !ticket) {
    return (
      <div className="flex flex-col gap-3">
        <h1 className="text-xl font-bold text-ink">채팅방</h1>
        <p className="text-sm text-ink-secondary">이 대화를 찾을 수 없어요.</p>
        <Link to="/chat" className="text-sm font-bold text-green-deep underline">
          채팅 목록으로
        </Link>
      </div>
    )
  }

  const messages = chatMessages.filter((m) => m.threadId === thread.id)
  const offerById = (id?: string) => priceOffers.find((o) => o.id === id)
  const reserved = priceOffers.find((o) => o.threadId === thread.id && o.status === 'ACCEPTED')

  function submitOffer(e: React.FormEvent) {
    e.preventDefault()
    if (!thread || !ticket) return
    const price = Number(offerPrice)
    if (Number.isFinite(price) && price > ticket.listPrice) {
      setOfferError(`정가(${won(ticket.listPrice)})를 넘는 금액은 제안할 수 없어요.`)
      return
    }
    if (!createPriceOffer(thread.id, price)) {
      setOfferError('제안가를 1원 이상의 정수로 입력해주세요.')
      return
    }
    setOfferError('')
    setOfferPrice('')
    setOfferOpen(false)
  }

  return (
    <div className="flex flex-col gap-3">
      <h1 className="sr-only">채팅방</h1>

      {/* 원본 `.chat-product-bar` — 이 대화가 걸린 매물 요약 */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-surface p-3 shadow-sm">
        <div className="flex min-w-0 items-center gap-2.5">
          <img
            src={ticket.poster}
            alt=""
            width={40}
            height={40}
            className="aspect-square h-10 w-10 shrink-0 rounded-sm border border-line-subtle bg-soft object-contain"
          />
          <div className="min-w-0">
            <h2 className="truncate text-sm font-extrabold text-ink">{ticket.title}</h2>
            <p className="text-xs text-ink-secondary">
              {ticket.dateLabel} · 판매가 {won(ticket.price)}
            </p>
            <p className="text-xs font-bold text-green-deep">
              {thread.peerName} ★ {thread.peerTrustScore}
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            aria-expanded={offerOpen}
            onClick={() => setOfferOpen((v) => !v)}
            className="min-h-[44px] rounded-sm border border-line bg-soft px-3 text-xs font-extrabold text-ink"
          >
            가격제안
          </button>
          <Link
            to={`/checkout/${ticket.id}`}
            className="flex min-h-[44px] items-center rounded-sm bg-ink px-3 text-xs font-extrabold text-surface"
          >
            안전결제 구매
          </Link>
        </div>
      </section>

      {offerOpen && (
        <form onSubmit={submitOffer} noValidate className="flex flex-col gap-2 rounded-md bg-surface p-4 shadow-sm">
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-semibold text-ink">제안가 (1매당)</span>
            <input
              type="number"
              min={1}
              max={ticket.listPrice}
              value={offerPrice}
              onChange={(e) => setOfferPrice(e.target.value)}
              aria-describedby="offer-hint"
              className="min-h-[44px] rounded-md border border-line bg-surface px-3 text-base text-ink focus:border-green focus:outline-none"
            />
          </label>
          <span id="offer-hint" className="text-xs text-ink-secondary">
            정가 {won(ticket.listPrice)} 이하만 제안할 수 있어요. 수락되면{' '}
            {thread.peerName}님이 10분간 단독 예약해 둡니다.
          </span>
          {offerError && (
            <p
              role="alert"
              className="rounded-md bg-orange-soft px-4 py-3 text-sm font-semibold text-ink"
            >
              {offerError}
            </p>
          )}
          <button
            type="submit"
            className="min-h-[44px] rounded-md bg-green-deep text-sm font-bold text-surface"
          >
            제안 보내기
          </button>
        </form>
      )}

      {/* 원본 10분 독점 예약 배너 — 수락된 제안이 있을 때만 */}
      {reserved && (
        <p className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-green-deep px-3 py-2 text-xs font-bold text-surface">
          <span>[단독 예약 중] 제안가 {won(reserved.pricePerTicket)}에 결제 가능</span>
          {/* 원본은 라이브 카운트다운이지만 프로토타입에 타이머가 없다 —
              수락 시 store가 확정한 `reserveLabel`을 그대로 그린다. */}
          <span className="rounded-sm bg-ink/25 px-1.5 py-0.5">{reserved.reserveLabel}</span>
        </p>
      )}

      <div className="flex flex-col gap-3">
        {messages.map((m) => {
          const offer = offerById(m.offerId)
          if (m.kind === 'offer' && offer) {
            return (
              <OfferSent
                key={m.id}
                offer={offer}
                ticket={ticket}
                onAccept={() => acceptPriceOffer(offer.id)}
              />
            )
          }
          if (m.kind === 'offerAccepted' && offer) {
            return <OfferAccepted key={m.id} offer={offer} ticket={ticket} />
          }
          return (
            <Bubble key={m.id} from={m.from}>
              {m.text}
            </Bubble>
          )
        })}
      </div>

      <ChatComposer
        label="메시지"
        placeholder="메시지를 입력하세요..."
        onSend={(text) => sendMessage(thread.id, text)}
      />
    </div>
  )
}
