import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../../auth/AuthProvider'
import { catalogApi } from '../../api/catalog'
import { tradeApi, type Order } from '../../api/commerce'
import { won } from '../../data/mockData'
import { sessionAt } from '../common/datetime'
import { zoneLabel } from '../common/zoneLabel'
import { ApiError } from '../../api/client'
import { USE_MOCK_API } from '../../config/runtime'
import { reviewWorkspace } from '../reviews/workspace'
import { useProfileResource } from '../profile/useProfileResource'
import { LoadingState } from '../common/AsyncState'
import { ChatError } from './ChatFeedback'
import OrderChatLink from './OrderChatLink'
import Button from '../common/Button'
import { buttonClass } from '../common/buttonStyles'
import { limitText } from '../common/textLength'
import Modal from '../common/Modal'
import { deliveryLabel } from '../common/deliveryLabels'


/** `1층 A구역 9열` — 없는 칸은 건너뛴다. 좌석 지정이 아닌 스탠딩은 등급만 남는다. */
function seatLine(listing: NonNullable<Order['listing']>): string {
  const parts = [
    listing.seatGrade,
    listing.floor == null ? null : `${listing.floor}층`,
    zoneLabel(listing.zone),
    listing.rowNo == null ? null : `${listing.rowNo}열`,
  ].filter(Boolean)
  return parts.join(' ')
}

const statusLabels = {
  PAID: '티켓 전달을 기다리고 있어요', TICKET_SENT: '티켓 전달 완료', CONFIRMED: '구매확정 완료',
  REFUND_PENDING: '환불 처리 중', CANCELLED: '판매자 취소', DISPUTED: '문제 확인 중', REFUNDED: '환불 완료',
}

// Existing prototype order ids are not server ids. Numeric orders use the existing REST client.
export default function OrderChatSummary({ orderId }: { orderId: number }) {
  const { token, user } = useAuth()
  const request = useCallback(async (): Promise<Order> => {
    if (!token) throw new ApiError(401, 'UNAUTHENTICATED', '로그인이 필요합니다.')
    if (!Number.isSafeInteger(orderId) || orderId <= 0) throw new ApiError(404, 'ORDER_NOT_FOUND', '주문을 찾을 수 없습니다.')
    if (!USE_MOCK_API) return tradeApi.order(token, orderId)
    const preview = await reviewWorkspace.order(token, orderId)
    // 리뷰 미리보기의 listing은 공연 id·회차만 있는 요약이라 주문 상세 좌석 카드에 쓰지 않는다.
    return { ...preview, listing: undefined, listingId: 0, unitPrice: 0, quantity: 1, shippingFee: 0, totalAmount: 0, pointsUsed: 0, cardChargedAmount: 0, version: 0, allowedActions: [] }
  }, [token, orderId])
  const { data, loading, error, reload } = useProfileResource(`${token}:${orderId}`, request)
  // 주문 응답이 공연 id만 주므로 제목은 따로 읽는다. 실패해도 나머지는 그대로 그린다 —
  // 제목이 없다고 금액·좌석·다음 할 일을 못 보여줄 이유가 없다.
  const [title, setTitle] = useState('')
  const performanceId = data?.listing?.performanceId
  useEffect(() => {
    if (!performanceId) return
    let active = true
    catalogApi.performance(performanceId)
      .then((performance) => { if (active) setTitle(performance.title) })
      .catch(() => { if (active) setTitle('') })
    return () => { active = false }
  }, [performanceId])
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState<unknown>(null)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [receiptOpen, setReceiptOpen] = useState(false)
  const [cancelOpen, setCancelOpen] = useState(false)
  /** 방금 수령을 기록했는가. 기록 뒤에는 `구매확정` 버튼이 하나 더 생길 뿐이라 다음에 할 일이 이어진다는 것이 보이지 않았다(ESCROW-STATE-010). */
  const [justReceived, setJustReceived] = useState(false)
  const [reason, setReason] = useState('')
  const mutate = async (action: () => Promise<unknown>, onDone?: () => void) => {
    if (busy) return
    setBusy(true); setActionError(null); setJustReceived(false)
    try { await action(); setConfirmOpen(false); setReceiptOpen(false); setCancelOpen(false); setReason(''); onDone?.(); await reload() }
    catch (cause) { setActionError(cause) }
    finally { setBusy(false) }
  }
  return <div className="grid w-full gap-4"><h1 className="sr-only">주문 상세</h1>
    {loading && <LoadingState />}{!!error && <ChatError error={error} retry={() => void reload()} />}
    {data && <>
      {/* 무슨 티켓인지가 이 화면에 한 줄도 없었다. 구매 내역에서 들어오면 공연·좌석·금액이
          모두 사라져, 주문번호와 버튼만 남은 화면이 된다. */}
      {data.listing && <section className="grid gap-3 rounded-lg border border-line bg-surface p-4">
        <p className="w-fit rounded-pill bg-orange-soft px-2 py-0.5 text-xs font-semibold text-ink">{statusLabels[data.status]}</p>
        <div>
          <h2 className="text-base font-extrabold text-ink">{title || '공연 정보를 불러오는 중이에요'}</h2>
          <p className="mt-1 text-sm text-ink-secondary">{sessionAt(data.listing.sessionStartsAt)}</p>
        </div>
        <dl className="grid grid-cols-2 gap-2 text-sm">
          <div><dt className="text-xs text-ink-secondary">좌석</dt><dd className="font-bold">{seatLine(data.listing)}</dd></div>
          <div><dt className="text-xs text-ink-secondary">매수</dt><dd className="font-bold">{data.quantity}매</dd></div>
          {data.deliveryMethod && <div><dt className="text-xs text-ink-secondary">전달 방법</dt><dd className="font-bold">{deliveryLabel(data.deliveryMethod)}</dd></div>}
          <div><dt className="text-xs text-ink-secondary">결제 금액</dt><dd className="font-bold">{won(data.totalAmount)}</dd></div>
        </dl>
        <p className="text-xs text-ink-secondary">주문번호 {data.id}</p>
      </section>}
      <section className="grid gap-3 rounded-lg border border-line bg-surface p-4"><h2 className="font-bold text-ink">다음 할 일</h2>
        <div className="grid gap-2 sm:grid-cols-2"><OrderChatLink orderId={data.id} />
          {data.allowedActions?.includes('MARK_TICKET_SENT') && <Button busy={busy} onClick={() => token && void mutate(() => tradeApi.markTicketSent(token, data.id, data.version))}>티켓 전달 완료</Button>}
          {data.allowedActions?.includes('MARK_TICKET_RECEIVED') && <Button busy={busy} onClick={() => setReceiptOpen(true)}>티켓 수령 확인</Button>}
          {data.allowedActions?.includes('CONFIRM') && <Button busy={busy} onClick={() => setConfirmOpen(true)}>구매확정</Button>}
          {data.allowedActions?.includes('OPEN_DISPUTE') && <Link className={buttonClass('secondary')} to={`/trade/${data.id}/dispute`}>문제 신고</Link>}
          {data.allowedActions?.includes('CANCEL') && <Button variant="danger" disabled={busy} onClick={() => setCancelOpen(value => !value)}>판매 취소</Button>}
        </div>
        {cancelOpen && <form className="grid gap-2 rounded-md bg-soft p-3" onSubmit={event => { event.preventDefault(); if (token && reason.trim()) void mutate(() => tradeApi.cancelOrder(token, data.id, data.version, reason.trim())) }}><label className="text-sm font-bold" htmlFor="cancel-reason">취소 사유</label><textarea id="cancel-reason" value={reason} maxLength={500} onChange={event => setReason(limitText(event.target.value, 500))} className="min-h-24 rounded-md border border-line bg-surface p-3" placeholder="구매자에게 전달할 취소 사유를 입력하세요." /><Button type="submit" variant="danger" busy={busy} disabled={!reason.trim()}>취소 확정</Button></form>}
        {/* 수령 확인은 구매확정이 아니다(ESCROW-STATE-010). 구매확정은 TICKET_SENT에서만 받으므로(ESCROW-STATE-002)
            같은 자리에서 이어서 누를 수 있게 말해 준다 — 자동으로 확정하지는 않는다. */}
        {justReceived && data.allowedActions?.includes('CONFIRM') && <p role="status" className="rounded-md bg-green-soft p-3 text-sm text-ink">티켓 수령을 기록했어요. 아직 구매확정은 아니에요 — 이상이 없으면 <b>구매확정</b>을 눌러 주세요.</p>}
        {/* 구매확정 뒤 리뷰로 가는 길은 구매 목록 카드에만 있었다(S15P21B105-274). 구매자에게만 보인다. */}
        {data.status === 'CONFIRMED' && user?.id === data.buyerId && <Link className={buttonClass('secondary')} to={`/trade/${data.id}/review`}>리뷰 작성</Link>}
        {data.allowedActions?.includes('MARK_TICKET_SENT') && <p className="text-xs text-ink-secondary">티켓을 보냈다면 전달 완료를 눌러 구매자가 수령 확인과 구매확정을 진행할 수 있게 해주세요.</p>}
      </section>
      {!!actionError && <ChatError error={actionError} retry={() => void reload()} />}
      <Link className="inline-flex min-h-11 items-center justify-center text-sm font-bold text-ink-secondary underline" to="/chat">전체 주문 채팅 보기</Link>
      <Modal open={confirmOpen} onClose={() => { if (!busy) setConfirmOpen(false) }} title="구매를 확정할까요?" placement="bottom">
        <p className="text-sm leading-6 text-ink-secondary">티켓을 정상적으로 전달받고 사용할 수 있는지 확인해주세요. 구매확정 후에는 판매자에게 정산이 진행되며 되돌릴 수 없습니다.</p>
        <div className="mt-4 flex gap-2">
          <Button variant="secondary" disabled={busy} onClick={() => setConfirmOpen(false)}>취소</Button>
          <Button busy={busy} onClick={() => token && void mutate(() => tradeApi.confirmOrder(token, data.id, data.version))}>구매확정</Button>
        </div>
      </Modal>
      <Modal open={receiptOpen} onClose={() => { if (!busy) setReceiptOpen(false) }} title="티켓을 수령했나요?" placement="bottom">
        <p className="text-sm leading-6 text-ink-secondary">실제로 티켓을 전달받은 경우에만 확인해주세요. 수령 확인 뒤에는 구매확정 버튼이 열리며, 문제가 있으면 문제 신고를 선택할 수 있어요.</p>
        <div className="mt-4 flex gap-2">
          <Button variant="secondary" disabled={busy} onClick={() => setReceiptOpen(false)}>아직 받지 못했어요</Button>
          <Button busy={busy} onClick={() => token && void mutate(() => tradeApi.markTicketReceived(token, data.id, data.version), () => setJustReceived(true))}>수령 확인</Button>
        </div>
      </Modal>
    </>}
  </div>
}
