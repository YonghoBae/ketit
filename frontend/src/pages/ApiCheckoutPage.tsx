import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useParams, useSearchParams } from 'react-router'
import { ApiError, createIdempotencyKey, tradeApi, type PaymentStatus } from '../api'
import { useListingDetail } from '../api/useListingDetail'
import { useAuth } from '../auth/AuthProvider'
import { won } from '../data/mockData'
import { ErrorState, LoadingState } from '../features/common/AsyncState'
import { mountTossWidget } from '../payments/tossWidget'
import { calculateCheckout, isMatchingCallback, type CheckoutAttempt } from '../payments/checkout'

const deliveryLabel: Record<string, string> = { PIN: '모바일 PIN', ONSITE: '현장 전달', SHIPPING: '실물 배송', OTHER: '기타' }
const ATTEMPT_KEY = 'ketit.checkout.attempt'

function readAttempt(): CheckoutAttempt | null {
  try { return JSON.parse(sessionStorage.getItem(ATTEMPT_KEY) ?? 'null') as CheckoutAttempt | null }
  catch { return null }
}

export default function ApiCheckoutPage() {
  const { ticketId } = useParams()
  const listingId = ticketId && /^\d+$/.test(ticketId) ? Number(ticketId) : null
  const detail = useListingDetail(listingId)
  const { token, user, refreshUser } = useAuth()
  const [params] = useSearchParams()
  const offerId = /^\d+$/.test(params.get('offerId') ?? '') ? Number(params.get('offerId')) : null
  const offeredUnitPrice = /^\d+$/.test(params.get('offerPrice') ?? '') ? Number(params.get('offerPrice')) : null
  const [deliveryMethod, setDeliveryMethod] = useState(params.get('deliveryMethod') ?? '')
  const [pointsUsed, setPointsUsed] = useState(Number(params.get('pointsUsed')) || 0)
  const [submitting, setSubmitting] = useState(false)
  const [widget, setWidget] = useState<Awaited<ReturnType<typeof mountTossWidget>> | null>(null)
  const [widgetError, setWidgetError] = useState<Error | null>(null)
  const [error, setError] = useState<Error | null>(null)
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus | null>(null)
  const [completedOrderId, setCompletedOrderId] = useState<number | null>(null)
  const mountedAmount = useRef<number | null>(null)

  const listing = detail.data?.listing
  const selectedDelivery = deliveryMethod || listing?.delivery[0] || ''
  const unitPrice = offerId && offeredUnitPrice ? offeredUnitPrice : listing?.currentUnitPrice ?? 0
  const amounts = useMemo(() => calculateCheckout(unitPrice, listing?.quantity ?? 0, selectedDelivery, pointsUsed, user?.pointBalance ?? 0), [listing?.quantity, pointsUsed, selectedDelivery, unitPrice, user?.pointBalance])
  const { shippingFee, maxPoints, pointsUsed: safePoints, cardAmount } = amounts
  const callbackPaymentKey = params.get('paymentKey')
  const callbackOrderId = params.get('orderId')
  const callbackAmount = Number(params.get('amount'))
  const callbackCode = params.get('code')
  const clientKey = import.meta.env.VITE_TOSS_CLIENT_KEY as string | undefined
  const callbackAttempt = readAttempt()
  const validCallback = Boolean(callbackPaymentKey && isMatchingCallback(callbackAttempt, { orderId: callbackOrderId, amount: callbackAmount, listingId }))

  useEffect(() => {
    if (!clientKey || !user || cardAmount <= 0 || callbackPaymentKey || mountedAmount.current === cardAmount) return
    let active = true
    setWidget(null); setWidgetError(null)
    mountTossWidget({ clientKey, customerKey: `ketit-${user.id}`, amount: cardAmount, selector: '#toss-payment-methods' })
      .then((next) => { if (active) { mountedAmount.current = cardAmount; setWidget(next) } })
      .catch((cause: unknown) => { if (active) setWidgetError(cause instanceof Error ? cause : new Error('결제창을 불러오지 못했습니다.')) })
    return () => { active = false }
  }, [callbackPaymentKey, cardAmount, clientKey, user])

  if (listingId === null || detail.notFound) return <Navigate to="/" replace />
  if (detail.loading) return <LoadingState message="결제 정보를 불러오는 중이에요." />
  if (!listing || !detail.data) return <ErrorState error={detail.error} title="결제 정보를 불러오지 못했어요." />

  const confirmPurchase = async (attempt: CheckoutAttempt, paymentKey?: string) => {
    if (!token || submitting) return
    setSubmitting(true); setError(null)
    try {
      const body = { ...(attempt.amount > 0 ? { paymentKey: paymentKey!, amount: attempt.amount } : {}), deliveryMethod: attempt.deliveryMethod, pointsUsed: attempt.pointsUsed }
      const result = attempt.offerId
        ? await tradeApi.purchaseOffer(token, attempt.offerId, body, attempt.orderId)
        : await tradeApi.purchaseListing(token, listing.listingId, { ...body, expectedUnitPrice: attempt.unitPrice }, attempt.orderId)
      if (result.orderId && result.orderStatus === 'PAID') {
        sessionStorage.removeItem(ATTEMPT_KEY); setCompletedOrderId(result.orderId)
        await refreshUser().catch(() => undefined)
      } else {
        const current = await tradeApi.payment(token, result.paymentId).catch(() => null)
        if (current?.state === 'PAID' && current.orderId) { sessionStorage.removeItem(ATTEMPT_KEY); setCompletedOrderId(current.orderId) }
        else setPaymentStatus(current ?? { id: result.paymentId, state: 'UNDER_REVIEW', orderId: null, nextAction: '관리자 확인 중입니다.' })
      }
    } catch (cause) { setError(cause instanceof Error ? cause : new Error('결제 승인에 실패했습니다.')) }
    finally { setSubmitting(false) }
  }

  const startPayment = async () => {
    if (submitting || !selectedDelivery) return
    const performanceTitle = detail.data?.performance.title ?? '티켓'
    const attempt: CheckoutAttempt = { orderId: createIdempotencyKey(), listingId: listing.listingId, offerId, deliveryMethod: selectedDelivery, pointsUsed: safePoints, amount: cardAmount, unitPrice }
    sessionStorage.setItem(ATTEMPT_KEY, JSON.stringify(attempt))
    if (cardAmount === 0) { await confirmPurchase(attempt); return }
    if (!widget) return
    setSubmitting(true); setError(null)
    const query = new URLSearchParams({ deliveryMethod: selectedDelivery, pointsUsed: String(safePoints) })
    if (offerId) query.set('offerId', String(offerId))
    if (offeredUnitPrice) query.set('offerPrice', String(offeredUnitPrice))
    const returnUrl = `${window.location.origin}/checkout/${listing.listingId}?${query}`
    try {
      await widget.requestPayment({ orderId: attempt.orderId, orderName: `${performanceTitle} ${listing.quantity}매`, successUrl: returnUrl, failUrl: returnUrl, customerEmail: user?.email, customerName: user?.nickname, customerMobilePhone: user?.phoneNumber?.replace(/\D/g, '') })
    } catch (cause) { setError(cause instanceof Error ? cause : new Error('결제창을 열지 못했습니다.')); setSubmitting(false) }
  }

  if (completedOrderId) return <div className="rounded-md bg-surface p-8 text-center"><p className="text-xl font-bold">안전결제가 완료됐어요.</p><p className="mt-2 text-sm text-ink-secondary">서버에서 확인된 주문번호 {completedOrderId}</p><Link to="/my/purchases" className="mt-5 inline-flex min-h-12 items-center rounded-md bg-ink px-6 font-bold text-surface">구매 내역 보기</Link></div>

  return <div className="mx-auto flex w-full max-w-2xl flex-col gap-5"><div><p className="text-xs font-bold text-green-deep">KETIT SAFE PAY</p><h1 className="mt-1 text-2xl font-bold">{offerId ? '제안가 안전결제' : '안전결제'}</h1><p className="mt-1 text-sm text-ink-secondary">매물 전량을 결제하며, 승인 결과는 서버 확인 후 확정됩니다.</p></div>
    <section className="flex gap-4 rounded-md bg-surface p-4 shadow-sm">{detail.data.performance.posterUrl && <img src={detail.data.performance.posterUrl} alt="" className="aspect-[2/3] w-20 rounded-sm object-cover" />}<div><h2 className="font-bold">{detail.data.performance.title}</h2><p className="text-sm text-ink-secondary">{listing.seatGrade} · 전량 {listing.quantity}매</p><p className="mt-2 text-lg font-bold">매당 {won(unitPrice)}</p>{offerId && <p className="mt-1 text-xs font-bold text-green-deep">수락된 제안 #{offerId}</p>}</div></section>
    <section><h2 className="font-bold">양도 방식</h2><div className="mt-2 flex flex-wrap gap-2">{listing.delivery.map((method) => <button key={method} type="button" aria-pressed={selectedDelivery === method} disabled={Boolean(callbackPaymentKey)} onClick={() => { setDeliveryMethod(method); mountedAmount.current = null }} className={`min-h-11 rounded-md border px-4 text-sm font-semibold ${selectedDelivery === method ? 'border-green-deep bg-green-soft' : 'border-line bg-surface'}`}>{deliveryLabel[method] ?? method}</button>)}</div></section>
    <section className="rounded-md bg-surface p-4"><div className="flex items-end justify-between"><h2 className="font-bold">포인트</h2><button type="button" disabled={Boolean(callbackPaymentKey)} onClick={() => { setPointsUsed(maxPoints); mountedAmount.current = null }} className="min-h-11 text-sm font-bold text-green-deep">전액 사용</button></div><p className="text-xs text-ink-secondary">사용 가능 {won(maxPoints)}</p><input aria-label="사용할 포인트" type="number" min={0} max={maxPoints} step={1} disabled={Boolean(callbackPaymentKey)} value={safePoints} onChange={(event) => { setPointsUsed(Math.min(maxPoints, Math.max(0, Number(event.target.value) || 0))); mountedAmount.current = null }} className="mt-2 min-h-11 w-full rounded-md border border-line px-3" /></section>
    <dl className="rounded-md bg-surface p-4 text-sm"><div className="flex justify-between"><dt>티켓 금액</dt><dd>{won(unitPrice * listing.quantity)}</dd></div><div className="mt-2 flex justify-between"><dt>배송비</dt><dd>{won(shippingFee)}</dd></div><div className="mt-2 flex justify-between"><dt>플랫폼 수수료</dt><dd>0원</dd></div><div className="mt-2 flex justify-between"><dt>포인트 사용</dt><dd>-{won(safePoints)}</dd></div><div className="mt-3 flex justify-between border-t border-line pt-3 font-bold"><dt>카드 결제금액</dt><dd>{won(cardAmount)}</dd></div></dl>
    {cardAmount > 0 && !callbackPaymentKey && <section className="rounded-md bg-surface p-4"><h2 className="font-bold">결제수단</h2>{clientKey ? <div key={cardAmount} id="toss-payment-methods" className="mt-2 min-h-24" /> : <p role="note" className="mt-2 rounded-md bg-orange-soft p-3 text-sm">토스 클라이언트 키가 설정되지 않아 실제 결제창 연동을 확인할 수 없습니다.</p>}{widgetError && <ErrorState error={widgetError} title="결제창을 불러오지 못했어요." />}</section>}
    {callbackCode && <p role="alert" className="rounded-md bg-orange-soft p-4 text-sm font-semibold">결제가 취소되었거나 실패했습니다. 청구가 확정되지 않았으며 다시 시도할 수 있습니다.</p>}
    {callbackPaymentKey && !validCallback && <p role="alert" className="rounded-md bg-orange-soft p-4 text-sm font-semibold">결제 정보가 현재 주문과 일치하지 않습니다. URL 정보만으로 주문을 확정하지 않았습니다.</p>}
    {paymentStatus && <section role="status" className="rounded-md border border-green-line bg-green-soft p-4"><h2 className="font-bold">결제 결과 확인 중</h2><p className="mt-1 text-sm">{paymentStatus.nextAction}</p><p className="mt-2 text-xs text-ink-secondary">결제 번호 {paymentStatus.id} · 중복 결제를 시도하지 마세요.</p></section>}
    {error && <ErrorState error={error instanceof ApiError ? new Error(error.userMessage) : error} title="결제를 처리하지 못했어요." />}
    {validCallback && callbackAttempt ? <button type="button" disabled={submitting} onClick={() => confirmPurchase(callbackAttempt, callbackPaymentKey!)} className="min-h-[52px] rounded-md bg-ink text-base font-bold text-surface disabled:opacity-45">{submitting ? '서버에서 승인 확인 중...' : '결제 결과 확인하기'}</button> : !callbackPaymentKey && !callbackCode && <button type="button" disabled={submitting || (cardAmount > 0 && (!clientKey || !widget))} onClick={startPayment} className="min-h-[52px] rounded-md bg-ink text-base font-bold text-surface disabled:cursor-not-allowed disabled:opacity-45">{submitting ? '결제창 여는 중...' : cardAmount === 0 ? '포인트로 전액 결제하기' : `${won(cardAmount)} 결제하기`}</button>}
  </div>
}
