import { useCallback, useState } from 'react'
import { Link, Navigate, useLocation, useParams } from 'react-router'
import Toast from '../features/common/Toast'
import { CheckIcon } from '../AppShell/icons'
import { orderOriginLabel, won } from '../data/mockData'
import { useStore } from '../data/store'
import TicketStub from '../features/trade/TicketStub'
import EscrowTimeline from '../features/trade/EscrowTimeline'
import OrderChatSummary from '../features/chat/OrderChatSummary'
import PushPrompt from '../features/notifications/PushPrompt'
import { useAuth } from '../auth/AuthProvider'

export default function TradePage() {
  const { orderId } = useParams()
  if (/^[1-9][0-9]*$/.test(orderId ?? '')) return <ServerTradePage key={orderId} orderId={Number(orderId)} />
  return <PrototypeTradePage />
}

/**
 * 결제 화면이 주문을 만든 뒤 여기로 `replace` 이동하며 `state.notice`로 완료를 알린다.
 * 그 첫 진입에만 푸시 켜기 권유를 띄운다 — 판매자와 채팅할 일이 곧 생긴다(S15P21B105-364).
 * 토스트가 사라져도 권유는 남도록 진입 시점의 값으로 고정한다.
 */
function ServerTradePage({ orderId }: { orderId: number }) {
  const location = useLocation()
  const { token } = useAuth()
  const [notice, setNotice] = useState((location.state as { notice?: string } | null)?.notice ?? '')
  const [justPaid] = useState(notice !== '')
  const clearNotice = useCallback(() => setNotice(''), [])
  return <>
    {justPaid && <div className="mb-4"><PushPrompt token={token} /></div>}
    <OrderChatSummary orderId={orderId} />
    <Toast message={notice} onDone={clearNotice} />
  </>
}

function PrototypeTradePage() {
  const { orderId } = useParams()
  const { getOrder, getTicket, confirmOrder, markTicketSent } = useStore()
  // 실제 API 화면(OrderChatSummary)과 같은 흐름이다 — 판매자가 전달을 표시하지 않았으면 구매자가
  // 수령을 기록하고(ESCROW-STATE-010), 그 뒤에만 구매확정이 열린다(ESCROW-STATE-002).
  const [justReceived, setJustReceived] = useState(false)
  const order = getOrder(orderId ?? '')
  const ticket = order && getTicket(order.ticketId)

  if (!order || !ticket) return <Navigate to="/" replace />

  const confirmed = order.status === 'CONFIRMED'
  const ticketSent = order.status === 'TICKET_SENT'
  // DISPUTED 동안 구매확정·판매자 취소·자동확정이 모두 거부된다 (ESCROW-STATE-006).
  // 되돌리는 컨트롤도 두지 않는다.
  const disputed = order.status === 'DISPUTED'

  return (
    <div className="flex flex-col gap-5">
      <h1 className="sr-only">거래 진행</h1>
      <div className="grid grid-cols-1 gap-6 md:grid-cols-[1fr_360px]">
        <div className="flex flex-col gap-4">
          <section className="rounded-lg border border-green-line bg-green-soft p-5">
            <p className="text-xs font-extrabold tracking-[0.04em] text-brand-green">
              KETIT 에스크로 주문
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
              className="mx-auto mb-3 grid size-[50px] place-items-center rounded-pill border border-green-line bg-green-soft text-brand-green shadow-sm md:mx-0"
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
                ? '정산 전까지 문제 신고가 가능해요. 문제가 없으면 판매자에게 대금이 정산돼요.'
                : disputed
                  ? '관리자가 증빙을 검토하는 동안 구매확정과 판매자 정산이 모두 멈춰요.'
                  : '판매자 양도부터 양도 확인까지 거래 상태를 계속 확인해요.'}
            </p>
            <p className="mt-3 text-sm text-ink-secondary">
              {order.method} · {order.paidAtLabel}
            </p>
          </div>
          <section className="flex flex-col gap-2">
            <h2 className="text-base font-bold text-ink">주문 상태 흐름</h2>
            <EscrowTimeline order={order} />
          </section>
        </div>
        <TicketStub
          stub={
            <>
              {/* `티켓` 라벨은 뺐다 — 티켓 형태 카드 위에서 형태가 이미 하는 말이다. */}
              <p className="text-base font-bold text-ink">{ticket.title}</p>
              <p className="mt-0.5 text-sm text-ink-secondary">
                {ticket.dateLabel} · {ticket.seatGrade} {ticket.seatDetail} ·{' '}
                {ticket.quantityLabel}
              </p>
            </>
          }
        >
          <dl className="flex flex-col gap-2">
            <div className="flex justify-between gap-4">
              <dt className="text-sm text-ink-secondary">양도 방식</dt>
              <dd className="text-sm font-semibold text-ink">
                {ticket.deliveryOptions[0]} · 에스크로 결제
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-sm text-ink-secondary">구매 방식</dt>
              {/* 하드코딩하지 않는다 — 자동구매로 체결된 주문만 그렇게 말한다. */}
              <dd className="text-sm font-semibold text-ink">{orderOriginLabel(order)}</dd>
            </div>
          </dl>
          <dl className="flex flex-col gap-2 border-t border-line pt-4">
            <div className="flex justify-between gap-4">
              <dt className="text-sm text-ink-secondary">티켓 금액</dt>
              <dd className="text-sm font-semibold text-ink">{won(order.amount)}</dd>
            </div>
            {order.deliveryFee > 0 && <div className="flex justify-between gap-4">
              <dt className="text-sm text-ink-secondary">배송비</dt>
              <dd className="text-sm font-semibold text-ink">{won(order.deliveryFee)}</dd>
            </div>}
            <div className="flex justify-between gap-4">
              <dt className="text-sm text-ink-secondary">정가</dt>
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
          {disputed ? (
            <div className="flex flex-col gap-2">
              <p className="rounded-md bg-orange-soft px-4 py-3 text-center text-sm font-bold text-ink">
                분쟁 조정 중 (DISPUTED)
              </p>
              <p className="text-xs text-ink-secondary">
                신고가 접수돼 구매확정 · 판매자 취소 · 24시간 자동 구매확정이 모두 중단됐어요.
                조정 결과가 나오기 전까지 이 주문의 상태는 바뀌지 않아요.
              </p>
            </div>
          ) : confirmed ? (
            <div className="flex flex-col gap-2">
              <p className="rounded-md bg-green-soft px-4 py-3 text-center text-sm font-bold text-brand-green">
                구매확정 완료
              </p>
              <Link to="/my/reviews/write" className="inline-flex min-h-11 items-center justify-center font-bold text-brand-green">확정 주문 리뷰 보기</Link>
              <Link
                to={`/trade/${order.id}/dispute`}
                className="inline-flex min-h-11 items-center justify-center rounded-md border border-line px-3 text-sm font-bold text-ink transition-colors hover:bg-soft"
              >
                문제 신고
              </Link>
              <p className="text-xs text-ink-secondary">
                구매확정은 되돌릴 수 없어요. 다만 판매자 정산 전까지는 문제가 있으면 신고할 수 있어요.
              </p>
            </div>
          ) : (
            <>
              {/* 원본 `.escrow-actions` — 문제 신고 | 구매확정 2열. */}
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[1fr_1.3fr]">
                <Link
                  to={`/trade/${order.id}/dispute`}
                  className="flex min-h-[50px] items-center justify-center rounded-md border border-line px-3 text-center text-sm font-bold text-ink transition-colors hover:bg-soft"
                >
                  문제 신고
                </Link>
                {ticketSent ? (
                  <button
                    type="button"
                    onClick={() => confirmOrder(order.id)}
                    className="min-h-[50px] rounded-md bg-ink text-base font-bold text-surface transition-opacity hover:opacity-90"
                  >
                    구매확정하기
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => { markTicketSent(order.id); setJustReceived(true) }}
                    className="min-h-[50px] rounded-md bg-ink text-base font-bold text-surface transition-opacity hover:opacity-90"
                  >
                    티켓 수령 확인
                  </button>
                )}
              </div>
              {justReceived && ticketSent && <p role="status" className="rounded-md bg-green-soft p-3 text-sm text-ink">티켓 수령을 기록했어요. 아직 구매확정은 아니에요 — 이상이 없으면 <b>구매확정하기</b>를 눌러 주세요.</p>}
              <p className="rounded-md border border-line bg-surface p-3 text-xs leading-relaxed text-ink-secondary">
                티켓 대금은 <b className="font-bold text-ink">공연 시작 후</b> 정산돼요.{' '}
                <b className="font-bold text-ink">현장 입장 확인을 위함이며</b>, 문제 신고가
                없으면 <b className="font-bold text-ink">공연 시작 24시간 후</b> 자동으로
                구매확정 처리됩니다.
              </p>
            </>
          )}
        </TicketStub>
      </div>
    </div>
  )
}
