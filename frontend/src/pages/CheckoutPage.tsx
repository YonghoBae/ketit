import { Link, Navigate, useNavigate, useParams } from 'react-router'
import { ShieldIcon } from '../AppShell/icons'
import { checkoutCopy, paymentMethods, won } from '../data/mockData'
import { useStore } from '../data/store'
import PriceBreakdown from '../features/ticket/PriceBreakdown'

/**
 * 원본 payment (3944). 티켓 상세의 구매 CTA는 여기로 오고, 주문(`createOrder`)은
 * 이 화면의 승인 버튼에서만 생긴다 — 상세 화면만으로는 주문이 만들어지지 않는다.
 *
 * 금액은 `PriceBreakdown`이 그린다. 체크아웃이 총액을 따로 계산해 두 번째 진실
 * 원본을 만들지 않기 위해서다(상세·거래 화면과 항상 같은 숫자가 나온다).
 */
export default function CheckoutPage() {
  const { ticketId } = useParams()
  const { getTicket, createOrder } = useStore()
  const navigate = useNavigate()
  const ticket = getTicket(ticketId ?? '')

  if (!ticket) return <Navigate to="/" replace />

  const card = paymentMethods.find((m) => m.primary) ?? paymentMethods[0]
  const total = ticket.price + ticket.deliveryFee + checkoutCopy.platformFee

  const pay = () => {
    const order = createOrder(ticket.id)
    navigate(`/trade/${order.id}`, { replace: true })
  }

  return (
    <div className="flex flex-col gap-5">
      <h1 className="sr-only text-2xl font-bold text-ink md:not-sr-only">안전결제</h1>
      <div className="grid grid-cols-1 gap-6 md:grid-cols-[1fr_360px]">
        <div className="flex flex-col gap-4">
          {/* 원본 `.pay-card` */}
          <section className="flex gap-3 rounded-md bg-surface p-4">
            <img
              src={ticket.poster}
              alt=""
              width={320}
              height={440}
              className="aspect-[2/3] w-16 shrink-0 rounded-sm object-cover"
            />
            <div className="min-w-0">
              <h2 className="text-base font-bold text-ink">{ticket.title}</h2>
              <p className="mt-0.5 text-sm text-ink-secondary">
                {ticket.dateLabel} · {ticket.seatGrade} {ticket.seatDetail} ·{' '}
                {ticket.quantityLabel}
              </p>
              <p className="mt-1 text-base font-extrabold text-ink">{won(ticket.price)}</p>
            </div>
          </section>

          {/* 원본 `.pay-section` 주문 결제 금액 — 제목은 카드 바깥·위, 금액은 표면 위 민무늬 행이다. */}
          <section aria-labelledby="amount-title">
            <h2 id="amount-title" className="mb-2 text-sm font-bold text-ink">
              주문 결제 금액
            </h2>
            <div className="rounded-md bg-surface p-4">
              <PriceBreakdown
                listPrice={ticket.listPrice}
                price={ticket.price}
                deliveryFee={ticket.deliveryFee}
                deliveryLabel={ticket.delivery}
              />
              {/* 원본 `.cap-bar` */}
              <div className="mt-3 flex gap-2 rounded-sm border border-green-line bg-green-soft p-2.5">
                <ShieldIcon className="mt-0.5 size-4 shrink-0 text-green-deep" />
                <p className="text-xs text-ink">
                  정가보다 <b className="font-bold">{won(ticket.listPrice - ticket.price)}</b>{' '}
                  낮아요. {checkoutCopy.capNote}
                </p>
              </div>
            </div>
          </section>

          {/* 원본 `.protection` */}
          <div className="rounded-md bg-green-soft p-4">
            <strong className="text-sm font-bold text-green-deep">
              {checkoutCopy.escrowTitle}
            </strong>
            <p className="mt-1 text-xs text-ink">{checkoutCopy.escrowBody}</p>
          </div>
        </div>

        {/* 원본 `.pay-section` 결제 수단 — 제목과 `카드 변경` 링크는 카드 바깥·위 한 줄이다. */}
        <section aria-labelledby="method-title" className="h-fit">
          <div className="mb-2 flex items-center justify-between gap-4">
            <h2 id="method-title" className="text-sm font-bold text-ink">
              결제 수단
            </h2>
            <Link
              to="/my/payments"
              className="flex min-h-[44px] items-center text-sm font-bold text-green-deep"
            >
              {checkoutCopy.changeMethodLabel}
            </Link>
          </div>
          {/* 원본 `.pay-section` — 카드 아트와 일시불 행이 흰 표면 위에 함께 앉는다. */}
          <div className="rounded-md bg-surface p-4 shadow-sm">
            {/* 원본 `.credit-card-plate` — 카드 원문·CVC는 어디에도 두지 않는다. */}
            <div className="rounded-md bg-ink p-4 text-surface shadow-md">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-extrabold tracking-[0.1em]">{card.brand}</p>
                  <p className="text-xs font-semibold text-line">{card.editionLabel}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {/* 원본 `.card-chip` — 금색 그라데이션은 토큰에 없어 line 톤으로 둔다. */}
                  <span aria-hidden="true" className="h-6 w-9 rounded-sm bg-line" />
                  {card.primary && (
                    <span className="rounded-pill border border-surface/30 bg-surface/20 px-2 py-0.5 text-xs font-bold text-surface">
                      기본 결제카드
                    </span>
                  )}
                </div>
              </div>
              <p className="mt-4 text-base tracking-[0.16em] tabular-nums">{card.maskedNumber}</p>
              {/* 원본 `.card-bottom-row` — 라벨 위, 값 아래. 한 줄로 합치지 않는다. */}
              <dl className="mt-4 flex justify-between gap-4 text-xs text-line">
                <div>
                  <dt>CARD HOLDER</dt>
                  <dd className="font-bold text-surface">{card.holder}</dd>
                </div>
                <div className="text-right">
                  <dt>EXPIRES</dt>
                  <dd className="font-bold text-surface">{card.expires}</dd>
                </div>
              </dl>
            </div>
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-sm bg-soft px-3 py-2">
              <span className="text-xs text-ink-secondary">{checkoutCopy.installmentLabel}</span>
              <span className="text-xs font-bold text-green-deep">
                {checkoutCopy.recurringLabel}
              </span>
            </div>
          </div>
        </section>
      </div>

      {/* 원본 `.pay-bottom`. 승인 버튼은 화면에 하나뿐이다 — 모바일에서는 고정 바,
          데스크톱에서는 본문 흐름 안의 버튼으로 자리만 바뀐다. */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface px-4 py-3 md:static md:border-0 md:bg-transparent md:p-0">
        <button
          type="button"
          onClick={pay}
          className="min-h-[52px] w-full rounded-md bg-ink text-base font-bold text-surface transition-colors hover:bg-ink-secondary"
        >
          {won(total)} 안전결제 승인하기
        </button>
      </div>
    </div>
  )
}
