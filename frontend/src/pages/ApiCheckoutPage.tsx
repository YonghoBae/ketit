import { useMemo, useState } from 'react'
import { Link, Navigate, useParams, useSearchParams } from 'react-router'
import { tradeApi } from '../api'
import { useListingDetail } from '../api/useListingDetail'
import { useAuth } from '../auth/AuthProvider'
import { won } from '../data/mockData'
import { ErrorState, LoadingState } from '../features/common/AsyncState'

const deliveryLabel: Record<string, string> = { PIN: '모바일 PIN', ONSITE: '현장 전달', SHIPPING: '실물 배송', OTHER: '기타' }

export default function ApiCheckoutPage() {
  const { ticketId } = useParams()
  const listingId = ticketId && /^\d+$/.test(ticketId) ? Number(ticketId) : null
  const detail = useListingDetail(listingId)
  const { token, user } = useAuth()
  const [params] = useSearchParams()
  const [deliveryMethod, setDeliveryMethod] = useState<string>('')
  const [pointsUsed, setPointsUsed] = useState(0)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<Error | null>(null)
  const [completedOrderId, setCompletedOrderId] = useState<number | null>(null)

  const listing = detail.data?.listing
  const selectedDelivery = deliveryMethod || listing?.delivery[0] || ''
  const shippingFee = selectedDelivery === 'SHIPPING' ? 3000 : 0
  const total = listing ? listing.currentUnitPrice * listing.quantity + shippingFee : 0
  const paymentKey = params.get('paymentKey')
  const callbackAmount = Number(params.get('amount'))
  const callbackReady = Boolean(paymentKey && Number.isInteger(callbackAmount))
  const cardAmount = Math.max(0, total - pointsUsed)
  const maxPoints = useMemo(() => Math.min(total, user?.pointBalance ?? 0), [total, user?.pointBalance])

  if (listingId === null || detail.notFound) return <Navigate to="/" replace />
  if (detail.loading) return <LoadingState message="결제 정보를 불러오는 중이에요." />
  if (!listing || !detail.data) return <ErrorState error={detail.error} title="결제 정보를 불러오지 못했어요." />

  const approve = async () => {
    if (!token || (cardAmount > 0 && (!paymentKey || callbackAmount !== cardAmount))) return
    setSubmitting(true); setError(null)
    try {
      const order = await tradeApi.purchaseListing(token, listing.listingId, {
        ...(cardAmount > 0 ? { paymentKey: paymentKey!, amount: callbackAmount } : {}),
        deliveryMethod: selectedDelivery,
        expectedUnitPrice: listing.currentUnitPrice,
        pointsUsed,
      })
      if (order.orderId) setCompletedOrderId(order.orderId)
      else setError(new Error('결제 결과를 확인 중입니다. 잠시 후 주문 내역에서 확인해주세요.'))
    } catch (cause) {
      setError(cause instanceof Error ? cause : new Error('결제 승인에 실패했습니다.'))
    } finally { setSubmitting(false) }
  }

  if (completedOrderId) return <div className="rounded-md bg-surface p-8 text-center"><p className="text-xl font-bold">안전결제가 완료됐어요.</p><p className="mt-2 text-sm text-ink-secondary">주문번호 {completedOrderId}</p><Link to="/my/purchases" className="mt-5 inline-flex min-h-12 items-center rounded-md bg-ink px-6 font-bold text-surface">구매 내역 보기</Link></div>

  return <div className="flex flex-col gap-5"><h1 className="text-2xl font-bold">안전결제</h1>
    <section className="flex gap-4 rounded-md bg-surface p-4">{detail.data.performance.posterUrl && <img src={detail.data.performance.posterUrl} alt="" className="aspect-[2/3] w-20 rounded-sm object-cover" />}<div><h2 className="font-bold">{detail.data.performance.title}</h2><p className="text-sm text-ink-secondary">{listing.seatGrade} · {listing.quantity}매</p><p className="mt-2 text-lg font-bold">{won(listing.currentUnitPrice)}</p></div></section>
    <section><h2 className="font-bold">양도 방식</h2><div className="mt-2 flex gap-2">{listing.delivery.map((method) => <button key={method} type="button" aria-pressed={selectedDelivery === method} onClick={() => setDeliveryMethod(method)} className={`min-h-11 rounded-md border px-4 text-sm font-semibold ${selectedDelivery === method ? 'border-green-deep bg-green-soft' : 'border-line bg-surface'}`}>{deliveryLabel[method] ?? method}</button>)}</div></section>
    <section className="rounded-md bg-surface p-4"><h2 className="font-bold">포인트</h2><p className="mt-1 text-xs text-ink-secondary">사용 가능 {won(maxPoints)}</p><input aria-label="사용할 포인트" type="number" min={0} max={maxPoints} step={1} value={pointsUsed} onChange={(event) => setPointsUsed(Math.min(maxPoints, Math.max(0, Number(event.target.value) || 0)))} className="mt-2 min-h-11 w-full rounded-md border border-line px-3" /></section>
    <dl className="rounded-md bg-surface p-4 text-sm"><div className="flex justify-between"><dt>티켓 금액</dt><dd>{won(listing.currentUnitPrice * listing.quantity)}</dd></div><div className="mt-2 flex justify-between"><dt>배송비</dt><dd>{won(shippingFee)}</dd></div><div className="mt-2 flex justify-between"><dt>포인트 사용</dt><dd>-{won(pointsUsed)}</dd></div><div className="mt-3 flex justify-between border-t border-line pt-3 font-bold"><dt>카드 결제금액</dt><dd>{won(cardAmount)}</dd></div></dl>
    {!callbackReady && cardAmount > 0 && <div role="note" className="rounded-md border border-orange-soft bg-orange-soft p-4 text-sm"><b>토스 결제 준비 API가 필요합니다.</b><p className="mt-1">백엔드에서 providerOrderId를 발급하는 계약이 추가되면 결제위젯 시작 버튼을 연결할 수 있습니다.</p></div>}
    {error && <ErrorState error={error} title="결제를 처리하지 못했어요." />}
    <button type="button" disabled={submitting || (cardAmount > 0 && !callbackReady)} onClick={approve} className="min-h-[52px] rounded-md bg-ink text-base font-bold text-surface disabled:cursor-not-allowed disabled:opacity-45">{submitting ? '승인 처리 중...' : callbackReady || cardAmount === 0 ? `${won(cardAmount)} 결제 승인하기` : '결제 준비 API 연결 대기'}</button>
  </div>
}
