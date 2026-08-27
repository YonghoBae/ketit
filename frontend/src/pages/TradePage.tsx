import { Link, Navigate, useParams } from 'react-router'
import { won } from '../data/mockData'
import { useStore } from '../data/store'
import EscrowTimeline from '../features/trade/EscrowTimeline'
import TransferTimeline from '../features/trade/TransferTimeline'

export default function TradePage() {
  const { orderId } = useParams()
  const { getOrder, getTicket, confirmOrder } = useStore()
  const order = getOrder(orderId ?? '')
  const ticket = order && getTicket(order.ticketId)

  if (!order || !ticket) return <Navigate to="/" replace />

  const confirmed = order.status === 'CONFIRMED'

  return (
    <div className="flex flex-col gap-5">
      <h1 className="sr-only text-2xl font-bold text-ink md:not-sr-only">거래 진행</h1>
      <div className="grid grid-cols-1 gap-6 md:grid-cols-[1fr_360px]">
        <div className="flex flex-col gap-4">
          <section className="rounded-lg border border-green-line bg-green-soft p-5">
            <p className="text-xs font-extrabold tracking-[0.04em] text-green-deep">
              GETIT 에스크로 주문
            </p>
            <h2 className="mt-1.5 text-[17px] font-extrabold tracking-[-0.03em] text-ink">
              {confirmed
                ? '보관하던 구매대금을 정산했어요'
                : '구매대금을 안전하게 보관 중이에요'}
            </h2>
            <p className="mt-2.5 text-[28px] font-extrabold tracking-[-0.04em] tabular-nums text-ink">
              {won(order.amount + order.deliveryFee)}
            </p>
          </section>
          <div className="rounded-md bg-surface p-5">
            <p className="text-lg font-bold text-ink">
              {confirmed ? '구매확정이 완료됐어요' : '안전결제가 완료됐어요'}
            </p>
            <p className="mt-1 text-sm text-ink-secondary">
              {confirmed
                ? '판매자 정산계좌로 대금이 입금됐어요. 이 주문은 종결됐어요.'
                : '판매자 양도부터 양도 확인까지 거래 상태를 계속 확인해요.'}
            </p>
            <p className="mt-3 text-sm text-ink-secondary">
              {order.method} · {won(order.amount + order.deliveryFee)} · {order.paidAtLabel}
            </p>
          </div>
          <section className="flex flex-col gap-2">
            <h2 className="text-sm font-bold text-ink">양도 진행</h2>
            <TransferTimeline order={order} />
          </section>
          <section className="flex flex-col gap-2">
            <h2 className="text-sm font-bold text-ink">주문 상태 흐름</h2>
            <EscrowTimeline order={order} />
          </section>
        </div>
        <aside className="flex h-fit flex-col gap-4 rounded-md bg-surface p-5">
          <div>
            <p className="text-xs text-ink-secondary">티켓</p>
            <p className="text-base font-bold text-ink">{ticket.title}</p>
            <p className="mt-0.5 text-sm text-ink-secondary">
              {ticket.dateLabel} · {ticket.seatGrade} {ticket.seatDetail} ·{' '}
              {ticket.quantityLabel}
            </p>
          </div>
          <dl className="flex flex-col gap-2 border-t border-line pt-4">
            <div className="flex justify-between gap-4">
              <dt className="text-sm text-ink-secondary">양도 방식</dt>
              <dd className="text-sm font-semibold text-ink">
                {ticket.deliveryOptions[0]} · 에스크로 결제
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-sm text-ink-secondary">구매 방식</dt>
              <dd className="text-sm font-semibold text-ink">조건부 예약구매 완료</dd>
            </div>
          </dl>
          <dl className="flex flex-col gap-2 border-t border-line pt-4">
            <div className="flex justify-between gap-4">
              <dt className="text-sm text-ink-secondary">티켓 금액</dt>
              <dd className="text-sm font-semibold text-ink">{won(order.amount)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-sm text-ink-secondary">배송비</dt>
              <dd className="text-sm font-semibold text-ink">{won(order.deliveryFee)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-sm text-ink-secondary">정가 (KOPIS 연동)</dt>
              <dd className="text-sm font-semibold text-ink-secondary line-through">
                {won(ticket.listPrice)}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-sm text-ink-secondary">플랫폼 중개 수수료</dt>
              <dd className="text-sm font-semibold text-ink">0원 (수수료 무료)</dd>
            </div>
            <div className="flex justify-between gap-4 border-t border-line pt-2">
              <dt className="text-sm font-semibold text-ink">판매자 정산 예정액</dt>
              <dd className="text-sm font-bold text-ink">
                {won(order.amount + order.deliveryFee)}
              </dd>
            </div>
          </dl>
          {confirmed ? (
            <p className="rounded-md bg-green-soft px-4 py-3 text-center text-sm font-semibold text-green-deep">
              정산 완료
            </p>
          ) : (
            <button
              type="button"
              onClick={() => confirmOrder(order.id)}
              className="min-h-[52px] rounded-md bg-green-deep text-base font-bold text-surface transition-colors hover:bg-green"
            >
              구매확정하기
            </button>
          )}
          {!confirmed && (
            <Link
              to="/my"
              className="flex min-h-[44px] items-center justify-center rounded-md border border-line px-4 text-sm font-semibold text-ink transition-colors hover:bg-soft"
            >
              문제 신고 (분쟁 접수)
            </Link>
          )}
          {!confirmed && (
            <p className="text-xs text-ink-secondary">
              구매확정하면 되돌릴 수 없어요. 확정하지 않으면 공연 시작 24시간 후 자동으로
              확정돼요.
            </p>
          )}
        </aside>
      </div>
    </div>
  )
}
