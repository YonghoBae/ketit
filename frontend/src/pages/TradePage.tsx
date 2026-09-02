import { Link, Navigate, useParams } from 'react-router'
import { CheckIcon } from '../AppShell/icons'
import { orderOriginLabel, orderStatusLabel, won } from '../data/mockData'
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
  // DISPUTED 동안 구매확정·판매자 취소·자동확정이 모두 거부된다 (ESCROW-STATE-006).
  // 되돌리는 컨트롤도 두지 않는다.
  const disputed = order.status === 'DISPUTED'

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
                : disputed
                  ? '분쟁 조정 중이라 정산이 보류됐어요'
                  : '구매대금을 안전하게 보관 중이에요'}
            </h2>
            <p className="mt-2.5 text-[28px] font-extrabold tracking-[-0.04em] tabular-nums text-ink">
              {won(order.amount + order.deliveryFee)}
            </p>
          </section>
          <div className="rounded-md bg-surface p-5 text-center md:text-left">
            {/* 원본 `.success-icon` — 50px 원형 체크 배지. */}
            <span
              aria-hidden="true"
              className="mx-auto mb-3 grid size-[50px] place-items-center rounded-pill border border-green-line bg-green-soft text-green-deep shadow-sm md:mx-0"
            >
              <CheckIcon className="size-6" />
            </span>
            <p className="text-lg font-bold text-ink">
              {confirmed
                ? '구매확정이 완료됐어요'
                : disputed
                  ? '문제 신고가 접수됐어요'
                  : '안전결제가 완료됐어요'}
            </p>
            <p className="mt-1 text-sm text-ink-secondary">
              {confirmed
                ? '판매자 정산계좌로 대금이 입금됐어요. 이 주문은 종결됐어요.'
                : disputed
                  ? '관리자가 증빙을 검토하는 동안 구매확정과 판매자 정산이 모두 멈춰요.'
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
        {/* 원본 escrow: 금액 카드 하나만 흰 카드고, 안내문 · 판매자 전용 관리 · 액션 행은
            페이지 바탕 위에 그대로 놓인다. 하나로 감싸면 「카드 안에 카드」가 된다. */}
        <aside className="flex h-fit flex-col gap-3">
          <div className="flex flex-col gap-4 rounded-md bg-surface p-5">
            {/* 원본 `.trade-card` — 5행 전부 좌측 레이블 + 우측 굵은 값. */}
            <dl className="flex flex-col gap-2">
              <div className="flex justify-between gap-4">
                <dt className="text-sm text-ink-secondary">티켓</dt>
                <dd className="text-right text-sm font-bold text-ink">{ticket.title}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="shrink-0 text-sm text-ink-secondary">회차 · 좌석</dt>
                <dd className="text-right text-sm font-bold text-ink">
                  {ticket.dateLabel} · {ticket.seatGrade} {ticket.seatDetail} ·{' '}
                  {ticket.quantityLabel}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-sm text-ink-secondary">결제 금액</dt>
                <dd className="text-right text-sm font-bold tabular-nums text-ink">
                  {won(order.amount + order.deliveryFee)}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="shrink-0 text-sm text-ink-secondary">양도 방식</dt>
                <dd className="text-right text-sm font-bold text-ink">
                  {ticket.deliveryOptions[0]} · 에스크로 결제
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="shrink-0 text-sm text-ink-secondary">구매 방식</dt>
                {/* 하드코딩하지 않는다 — 예약구매로 체결된 주문만 그렇게 말한다. */}
                <dd className="text-right text-sm font-bold text-ink">
                  {orderOriginLabel(order)}
                </dd>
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
          </div>
          {disputed ? (
            <div className="flex flex-col gap-2">
              <p className="rounded-md bg-orange-soft px-4 py-3 text-center text-sm font-bold text-ink">
                {orderStatusLabel.DISPUTED}
              </p>
              <p className="text-xs text-ink-secondary">
                신고가 접수돼 구매확정 · 판매자 취소 · 24시간 자동 구매확정이 모두 중단됐어요.
                조정 결과가 나오기 전까지 이 주문의 상태는 바뀌지 않아요.
              </p>
            </div>
          ) : confirmed ? (
            <div className="flex flex-col gap-2">
              <p className="rounded-md bg-green-soft px-4 py-3 text-center text-sm font-bold text-green-deep">
                구매확정 완료
              </p>
              <p className="text-xs text-ink-secondary">
                구매확정은 되돌릴 수 없어요. 보관하던 대금은 판매자 정산계좌로 지급됐고, 이
                주문은 더 이상 상태가 바뀌지 않아요.
              </p>
            </div>
          ) : (
            <>
              {/* 원본 순서: 안내문 → 판매자 전용 관리 → 액션 버튼. */}
              <p className="rounded-md border border-line bg-surface p-3 text-xs leading-relaxed text-ink-secondary">
                티켓 대금은 <b className="font-bold text-ink">공연 시작 후</b> 정산돼요.{' '}
                <b className="font-bold text-ink">현장 입장 확인을 위함이며</b>, 문제 신고가
                없으면 <b className="font-bold text-ink">공연 시작 24시간 후</b> 자동으로
                구매확정 처리됩니다.
              </p>
              {/* 원본 판매자 전용 데모 영역. 프로토타입에 판매자 세션이 없어
                  두 컨트롤은 어떤 상태도 바꾸지 않는다 — 비활성으로 둔다. */}
              <div className="rounded-sm border border-line bg-soft p-3">
                <p className="mb-2 text-[11px] font-bold text-ink-secondary">
                  [판매자 전용 관리]
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled
                    className="min-h-11 rounded-sm border border-line bg-surface px-3 text-[11px] font-bold text-ink-secondary"
                  >
                    티켓 전달완료 처리
                  </button>
                  <button
                    type="button"
                    disabled
                    className="min-h-11 rounded-sm border border-line bg-surface px-3 text-[11px] font-bold text-ink-secondary"
                  >
                    판매자 주문 취소
                  </button>
                </div>
                <p className="mt-2 text-[11px] text-ink-secondary">
                  프로토타입에는 판매자 세션이 없어 이 두 컨트롤은 동작하지 않아요.
                </p>
              </div>
              {/* 원본 `.escrow-actions` — 문제 신고 | 구매확정 2열. */}
              <div className="grid grid-cols-[1fr_1.3fr] gap-2.5">
                <Link
                  to={`/trade/${order.id}/dispute`}
                  className="flex min-h-[50px] items-center justify-center rounded-md border border-line px-3 text-center text-sm font-bold text-ink transition-colors hover:bg-soft"
                >
                  문제 신고 (분쟁 접수)
                </Link>
                <button
                  type="button"
                  onClick={() => confirmOrder(order.id)}
                  className="min-h-[50px] rounded-md bg-ink text-base font-bold text-surface transition-colors hover:bg-ink-secondary"
                >
                  구매확정하기
                </button>
              </div>
            </>
          )}
        </aside>
      </div>
    </div>
  )
}
