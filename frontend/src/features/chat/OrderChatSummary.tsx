import { useCallback, useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../../auth/AuthProvider'
import { tradeApi, type Order } from '../../api/commerce'
import { ApiError } from '../../api/client'
import { USE_MOCK_API } from '../../config/runtime'
import { reviewWorkspace } from '../reviews/workspace'
import { useProfileResource } from '../profile/useProfileResource'
import { LoadingState } from '../common/AsyncState'
import { ChatError } from './ChatFeedback'
import OrderChatLink from './OrderChatLink'
import Button from '../common/Button'
import { buttonClass } from '../common/buttonStyles'

const statusLabels = {
  PAID: '결제 완료 · 티켓 전달 전', TICKET_SENT: '티켓 전달 완료', CONFIRMED: '구매확정 완료',
  REFUND_PENDING: '환불 처리 중', CANCELLED: '판매자 취소', DISPUTED: '문제 확인 중', REFUNDED: '환불 완료',
}

// Existing prototype order ids are not server ids. Numeric orders use the existing REST client.
export default function OrderChatSummary({ orderId }: { orderId: number }) {
  const { token } = useAuth()
  const request = useCallback(async (): Promise<Order> => {
    if (!token) throw new ApiError(401, 'UNAUTHENTICATED', '로그인이 필요합니다.')
    if (!Number.isSafeInteger(orderId) || orderId <= 0) throw new ApiError(404, 'ORDER_NOT_FOUND', '주문을 찾을 수 없습니다.')
    if (!USE_MOCK_API) return tradeApi.order(token, orderId)
    const preview = await reviewWorkspace.order(token, orderId)
    return { ...preview, listingId: 0, unitPrice: 0, quantity: 1, shippingFee: 0, totalAmount: 0, pointsUsed: 0, cardChargedAmount: 0, version: 0, allowedActions: [] }
  }, [token, orderId])
  const { data, loading, error, reload } = useProfileResource(`${token}:${orderId}`, request)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState<unknown>(null)
  const [cancelOpen, setCancelOpen] = useState(false)
  const [reason, setReason] = useState('')
  const mutate = async (action: () => Promise<unknown>) => {
    if (busy) return
    setBusy(true); setActionError(null)
    try { await action(); setCancelOpen(false); setReason(''); await reload() }
    catch (cause) { setActionError(cause) }
    finally { setBusy(false) }
  }
  return <div className="grid w-full gap-4"><h1 className="sr-only">주문 상세</h1>
    {loading && <LoadingState />}{!!error && <ChatError error={error} retry={() => void reload()} />}
    {data && <>
      <section className="rounded-lg border border-green-line bg-green-soft p-5"><p className="text-xs font-bold text-brand-green">KETIT 안전거래 · 주문 #{data.id}</p><h2 className="mt-2 text-xl font-extrabold text-ink">{statusLabels[data.status]}</h2><p className="mt-2 text-sm text-ink-secondary">거래 상대와 전달 방법을 확인하고 현재 단계에 필요한 작업을 진행하세요.</p></section>
      <section className="grid gap-3 rounded-lg border border-line bg-surface p-4"><h2 className="font-bold text-ink">다음 할 일</h2>
        <div className="grid gap-2 sm:grid-cols-2"><OrderChatLink orderId={data.id} />
          {data.allowedActions?.includes('MARK_TICKET_SENT') && <Button busy={busy} onClick={() => token && void mutate(() => tradeApi.markTicketSent(token, data.id, data.version))}>티켓 전달 완료</Button>}
          {data.allowedActions?.includes('CONFIRM') && <Button busy={busy} onClick={() => token && void mutate(() => tradeApi.confirmOrder(token, data.id, data.version))}>티켓 확인 · 구매확정</Button>}
          {data.allowedActions?.includes('OPEN_DISPUTE') && <Link className={buttonClass('secondary')} to={`/trade/${data.id}/dispute`}>문제 신고</Link>}
          {data.allowedActions?.includes('CANCEL') && <Button variant="danger" disabled={busy} onClick={() => setCancelOpen(value => !value)}>판매 취소</Button>}
        </div>
        {cancelOpen && <form className="grid gap-2 rounded-md bg-soft p-3" onSubmit={event => { event.preventDefault(); if (token && reason.trim()) void mutate(() => tradeApi.cancelOrder(token, data.id, data.version, reason.trim())) }}><label className="text-sm font-bold" htmlFor="cancel-reason">취소 사유</label><textarea id="cancel-reason" value={reason} maxLength={500} onChange={event => setReason(event.target.value)} className="min-h-24 rounded-md border border-line bg-surface p-3" placeholder="구매자에게 전달할 취소 사유를 입력하세요." /><Button type="submit" variant="danger" busy={busy} disabled={!reason.trim()}>취소 확정</Button></form>}
      </section>
      {!!actionError && <ChatError error={actionError} retry={() => void reload()} />}
      <Link className="inline-flex min-h-11 items-center justify-center text-sm font-bold text-ink-secondary underline" to="/chat">전체 주문 채팅 보기</Link>
    </>}
  </div>
}
