import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useParams, useSearchParams } from 'react-router'
import { ApiError, createIdempotencyKey, priceOffersApi, tradeApi, type PaymentMethod, type PaymentStatus, type PriceOffer } from '../api'
import { useListingDetail } from '../api/useListingDetail'
import { useAuth } from '../auth/AuthProvider'
import { won } from '../data/mockData'
import { ErrorState, LoadingState } from '../features/common/AsyncState'
import { issuer, shortNumber } from '../features/my/paymentMethod'
import { mountTossWidget } from '../payments/tossWidget'
import { calculateCheckout, isMatchingCallback, type CheckoutAttempt } from '../payments/checkout'
import Modal from '../features/common/Modal'
import { CardFace, cardClass } from '../features/my/ui'
import { deliveryLabel } from '../features/common/deliveryLabels'
import { sessionAt } from '../features/common/datetime'
import { seatLabel } from '../features/ticket/seatLabel'

const ATTEMPT_KEY = 'ketit.checkout.attempt'
/** 등록 카드가 아니라 결제위젯으로 내겠다는 선택. */
const WIDGET = 'widget'

function readAttempt(): CheckoutAttempt | null {
  try { return JSON.parse(sessionStorage.getItem(ATTEMPT_KEY) ?? 'null') as CheckoutAttempt | null }
  catch { return null }
}

function writeAttempt(attempt: CheckoutAttempt | null) {
  // 저장소가 막힌 브라우저에서도 결제는 진행돼야 한다 — 못 적으면 매번 새 키가 될 뿐이다.
  try {
    if (attempt) sessionStorage.setItem(ATTEMPT_KEY, JSON.stringify(attempt))
    else sessionStorage.removeItem(ATTEMPT_KEY)
  }
  catch { /* 저장 실패는 무시한다 */ }
}

/**
 * 같은 내용으로 다시 결제하면 같은 `orderId`(= Idempotency-Key)를 쓴다.
 * 결과를 모르는 시도를 새 키로 다시 보내면 같은 주문이 두 번 들어간다.
 *
 * 결제 경로(`source`)도 지문에 들어간다. 서버는 같은 키에 대해 본문 해시까지 비교하므로,
 * 거절된 카드를 빼고 다음 경로로 옮겨 간 뒤 같은 키를 보내면 409 `IDEMPOTENCY_KEY_REUSED`로 막힌다.
 */
function reuseAttempt(next: Omit<CheckoutAttempt, 'orderId'>): CheckoutAttempt {
  const stored = readAttempt()
  const same = stored && (Object.keys(next) as (keyof typeof next)[]).every((key) => stored[key] === next[key])
  const attempt = same ? stored : { ...next, orderId: createIdempotencyKey() }
  writeAttempt(attempt)
  return attempt
}

/**
 * 결제수단 자체가 거절된 응답 — `PaymentMethodReader.requireUsable`가 내는 셋이다.
 * `FORBIDDEN`은 제안가 결제에서 "남의 가격제안"이라는 뜻이기도 해서(trade-api.md §4.5)
 * 그 경로에서는 카드 탓으로 보지 않는다.
 */
function isRefusedMethod(code: string, offerId: number | null): boolean {
  return code === 'PAYMENT_METHOD_NOT_FOUND' || code === 'PAYMENT_METHOD_INVALID' || (code === 'FORBIDDEN' && !offerId)
}

export default function ApiCheckoutPage() {
  const { ticketId } = useParams()
  const listingId = ticketId && /^\d+$/.test(ticketId) ? Number(ticketId) : null
  const detail = useListingDetail(listingId)
  const { token, user, refreshUser } = useAuth()
  const [params, setParams] = useSearchParams()
  // 진입 계약은 `?priceOfferId=`다(features/offers/README). 옛 `?offerId=`도 제안가 결제로 받는다 —
  // 제안 쿼리가 붙은 진입은 값이 잘못됐더라도 공개가 구매로 떨어뜨리지 않는다.
  const offerParam = params.get('priceOfferId') ?? params.get('offerId')
  const offerRequested = offerParam !== null
  const offerId = /^\d+$/.test(offerParam ?? '') ? Number(offerParam) : null
  // 제안 단가는 URL이 아니라 서버의 BUYER 제안 목록에서 읽는다.
  // 위젯에서 돌아온 뒤 제안이 목록에서 빠졌으면(예: 이미 PAID) 표시 단가만 시도 기록으로 채운다.
  const [offerLookup, setOfferLookup] = useState<{ offer: PriceOffer | null; unitPrice: number | null; loading: boolean }>({ offer: null, unitPrice: null, loading: offerId !== null })
  const [now, setNow] = useState(Date.now)
  const [deliveryMethod, setDeliveryMethod] = useState(params.get('deliveryMethod') ?? '')
  const [pointsUsed, setPointsUsed] = useState(Number(params.get('pointsUsed')) || 0)
  const [submitting, setSubmitting] = useState(false)
  const [widget, setWidget] = useState<Awaited<ReturnType<typeof mountTossWidget>> | null>(null)
  const [widgetError, setWidgetError] = useState<Error | null>(null)
  const [error, setError] = useState<Error | null>(null)
  const [methods, setMethods] = useState<PaymentMethod[]>([])
  const [methodsFailed, setMethodsFailed] = useState(false)
  const [source, setSource] = useState<number | typeof WIDGET | null>(null)
  const [picking, setPicking] = useState(false)
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus | null>(null)
  const [completedOrderId, setCompletedOrderId] = useState<number | null>(null)
  const mountedAmount = useRef<number | null>(null)

  const listing = detail.data?.listing
  const selectedDelivery = deliveryMethod || listing?.delivery[0] || ''
  const { offer, loading: offerLoading } = offerLookup
  // 제안 진입에서는 공개가로 대신 계산하지 않는다 — 제안을 못 읽었으면 결제 버튼이 없다.
  const unitPrice = offerRequested ? offerLookup.unitPrice ?? 0 : listing?.currentUnitPrice ?? 0
  const offerPayable = Boolean(offer && offer.status === 'ACCEPTED' && offer.expiresAt && Date.parse(offer.expiresAt) > now)
  const amounts = useMemo(() => calculateCheckout(unitPrice, listing?.quantity ?? 0, selectedDelivery, pointsUsed, user?.pointBalance ?? 0), [listing?.quantity, pointsUsed, selectedDelivery, unitPrice, user?.pointBalance])
  const { shippingFee, maxPoints, pointsUsed: safePoints, cardAmount } = amounts
  const callbackPaymentKey = params.get('paymentKey')
  const callbackOrderId = params.get('orderId')
  const callbackAmount = Number(params.get('amount'))
  const callbackCode = params.get('code')
  const callbackMessage = params.get('message')
  const clientKey = import.meta.env.VITE_TOSS_CLIENT_KEY as string | undefined
  const callbackAttempt = readAttempt()
  const validCallback = Boolean(callbackPaymentKey && isMatchingCallback(callbackAttempt, { orderId: callbackOrderId, amount: callbackAmount, listingId }))

  useEffect(() => {
    if (!token || offerId === null || listingId === null) return
    let active = true
    const settle = (found: PriceOffer | null) => {
      if (!active) return
      const stored = readAttempt()
      setOfferLookup({ offer: found, unitPrice: found?.offeredPrice ?? (stored?.offerId === offerId ? stored.unitPrice : null), loading: false })
    }
    priceOffersApi.list(token, { role: 'BUYER', listingId })
      .then(({ items }) => settle(items.find((item) => item.priceOfferId === offerId) ?? null))
      .catch(() => settle(null))
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => { active = false; window.clearInterval(timer) }
  }, [listingId, offerId, token])

  // 목록 조회가 실패해도 결제를 막지 않는다 — 위젯 경로로 떨어뜨린다.
  useEffect(() => {
    if (!token) return
    let active = true
    tradeApi.paymentMethods(token)
      .then(({ items }) => {
        if (!active) return
        const usable = items.filter((item) => item.status === 'ACTIVE' && item.revocation === 'NONE')
        setMethods(usable); setSource(usable[0]?.id ?? WIDGET)
      })
      .catch(() => { if (active) { setMethodsFailed(true); setSource(WIDGET) } })
    return () => { active = false }
  }, [token])

  useEffect(() => {
    // 등록 카드로 내는 사람에게 결제창을 준비시킬 이유가 없다.
    if (source !== WIDGET) return
    if (!clientKey || !user || cardAmount <= 0 || callbackPaymentKey || mountedAmount.current === cardAmount) return
    let active = true
    setWidget(null); setWidgetError(null)
    mountTossWidget({ clientKey, customerKey: `ketit-${user.id}`, amount: cardAmount, selector: '#toss-payment-methods' })
      .then((next) => { if (active) { mountedAmount.current = cardAmount; setWidget(next) } })
      .catch((cause: unknown) => { if (active) setWidgetError(cause instanceof Error ? cause : new Error('결제창을 불러오지 못했습니다.')) })
    return () => { active = false }
  }, [callbackPaymentKey, cardAmount, clientKey, source, user])

  const confirmPurchase = async (attempt: CheckoutAttempt, paymentKey?: string, paymentMethodId?: number) => {
    if (!token || submitting) return
    setSubmitting(true); setError(null)
    try {
      const body = { ...(attempt.amount > 0 ? { ...(paymentMethodId ? { paymentMethodId } : { paymentKey: paymentKey! }), amount: attempt.amount } : {}), deliveryMethod: attempt.deliveryMethod, pointsUsed: attempt.pointsUsed }
      const result = attempt.offerId
        ? await tradeApi.purchaseOffer(token, attempt.offerId, body, attempt.orderId)
        : await tradeApi.purchaseListing(token, attempt.listingId, { ...body, expectedUnitPrice: attempt.unitPrice }, attempt.orderId)
      if (result.orderId && result.orderStatus === 'PAID') {
        writeAttempt(null); setCompletedOrderId(result.orderId)
        await refreshUser().catch(() => undefined)
      } else {
        const current = await tradeApi.payment(token, result.paymentId).catch(() => null)
        if (current?.state === 'PAID' && current.orderId) { writeAttempt(null); setCompletedOrderId(current.orderId) }
        else setPaymentStatus(current ?? { id: result.paymentId, state: 'UNDER_REVIEW', orderId: null, nextAction: '관리자 확인 중입니다.' })
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause : new Error('결제 승인에 실패했습니다.'))
      if (cause instanceof ApiError) {
        // 서버가 "네 화면이 낡았다"고 알려준 경우다. 그대로 두면 사용자가 같은 값으로 다시
        // 눌러 같은 거절을 반복한다 — 사용자가 고칠 수 없는 값이라 우리가 다시 읽어야 한다.
        // 더치 매물의 단가는 시간의 함수라 특히 잘 어긋난다.
        if (cause.code === 'PRICE_CHANGED' || cause.code === 'LISTING_NOT_AVAILABLE') detail.reload()
        // 포인트 잔액은 다른 탭·주문이 먼저 썼을 수 있다(payments/README §2).
        if (cause.code === 'POINTS_INSUFFICIENT') await refreshUser().catch(() => undefined)
        // 4xx는 결과가 확정된 응답이고 서버가 그 응답을 키에 저장한다 — 같은 키로 또 보내면
        // 그 거절이 그대로 재생된다. 결과를 모르는 것은 전부 같은 키를 지킨다: 5xx, 진행 중 요청,
        // 그리고 status가 0인 ApiError(NETWORK_ERROR·INVALID_RESPONSE — 응답을 못 읽었을 뿐
        // 서버는 성공했을 수 있다. 새 키로 다시 보내면 이미 자기가 산 티켓에 대고
        // 409 LISTING_NOT_AVAILABLE을 보게 된다).
        if (cause.status >= 400 && cause.status < 500 && cause.code !== 'IDEMPOTENCY_REQUEST_IN_PROGRESS') writeAttempt(null)
        // 거절된 카드를 그대로 두면 다음 클릭이 같은 요청을 반복한다.
        if (paymentMethodId && isRefusedMethod(cause.code, attempt.offerId)) {
          const rest = methods.filter((method) => method.id !== paymentMethodId)
          setMethods(rest); setSource(rest[0]?.id ?? WIDGET)
        }
      }
    }
    finally { setSubmitting(false) }
  }

  const methodLabel = (method: PaymentMethod) =>
    `${method.alias} · ${issuer(method.issuerCode).name}카드${method.cardType ? ` ${method.cardType}` : ''} ${shortNumber(method.maskedNumber)}`
  const sourceOptions: { value: number | typeof WIDGET; label: string; method: PaymentMethod | null }[] = [
    ...methods.map((method) => ({ value: method.id, label: methodLabel(method), method })),
    { value: WIDGET, label: '다른 카드로 결제', method: null },
  ]
  const selectedMethod = methods.find((method) => method.id === source) ?? null
  const selectSource = (value: number | typeof WIDGET) => {
    setSource(value); mountedAmount.current = null; setWidget(null); setPicking(false)
  }

  const startPayment = async () => {
    // 이 버튼은 상세가 있는 화면에서만 그려진다. 콜백 전용 경로에는 없다.
    if (submitting || !selectedDelivery || !listing) return
    if (offerRequested && (offerId === null || !offerPayable)) return
    const performanceTitle = detail.data?.performance.title ?? '티켓'
    if (callbackCode) {
      // 실패·취소 콜백은 청구가 없다는 확정 결과이고 이 키로는 구매 API를 부른 적도 없다.
      // 같은 키를 다시 결제창에 넣으면 토스가 쓴 주문번호로 볼 수 있으니 새 키로 시작한다.
      if (readAttempt()?.orderId === callbackOrderId) writeAttempt(null)
      // 실패 안내는 지난 시도의 것이다 — 새 시도의 결과와 섞이지 않게 콜백 값을 걷어 낸다.
      const rest = new URLSearchParams(params)
      for (const key of ['code', 'message', 'orderId']) rest.delete(key)
      setParams(rest, { replace: true })
    }
    const attempt = reuseAttempt({ listingId: listing.listingId, offerId, deliveryMethod: selectedDelivery, pointsUsed: safePoints, amount: cardAmount, unitPrice, source: cardAmount > 0 && typeof source === 'number' ? source : WIDGET })
    if (cardAmount === 0) { await confirmPurchase(attempt); return }
    if (source !== WIDGET && source !== null) { await confirmPurchase(attempt, undefined, source); return }
    if (!widget) return
    setSubmitting(true); setError(null)
    const query = new URLSearchParams({ deliveryMethod: selectedDelivery, pointsUsed: String(safePoints) })
    if (offerId) query.set('priceOfferId', String(offerId))
    const returnUrl = `${window.location.origin}/checkout/${listing.listingId}?${query}`
    try {
      await widget.requestPayment({ orderId: attempt.orderId, orderName: `${performanceTitle} ${listing.quantity}매`, successUrl: returnUrl, failUrl: returnUrl, customerEmail: user?.email, customerName: user?.nickname, customerMobilePhone: user?.phoneNumber?.replace(/\D/g, '') })
    } catch (cause) { setError(cause instanceof Error ? cause : new Error('결제창을 열지 못했습니다.')); setSubmitting(false) }
  }

  if (listingId === null) return <Navigate to="/" replace />
  if (completedOrderId) return <div className="rounded-md bg-surface p-8 text-center"><p className="text-xl font-bold">안전결제가 완료됐어요.</p><p className="mt-2 text-sm text-ink-secondary">서버에서 확인된 주문번호 {completedOrderId}</p><p className="mt-2 text-sm text-ink-secondary">주문 채팅에서 판매자와 티켓 전달 방법을 확인할 수 있어요.</p><div className="mt-5 grid gap-2 sm:grid-cols-2"><Link to={`/trade/${completedOrderId}`} className="inline-flex min-h-12 items-center justify-center rounded-md bg-ink px-6 font-bold text-surface">주문·채팅 확인</Link><Link to="/my/purchases" className="inline-flex min-h-12 items-center justify-center rounded-md border border-line px-6 font-bold text-ink">구매 내역 보기</Link></div></div>

  // 위젯에서 돌아온 순간엔 카드가 이미 긁혔다. 매물 상세를 못 읽는다고 승인 확인까지 막으면
  // 청구만 남고 주문이 안 생긴다 — 회차 경과·판매자 숨김으로 그 매물이 404가 되는 것은 정상 경로다.
  // 결제에 필요한 값은 전부 시도 기록에 있으므로 상세 없이도 확정할 수 있다.
  if (validCallback && callbackAttempt && (detail.loading || !listing || !detail.data)) {
    return <div className="flex w-full flex-col gap-5">
      <div><p className="text-xs font-bold text-brand-green">KETIT SAFE PAY</p><h1 className="sr-only">결제 승인 확인</h1></div>
      <p role="note" className="rounded-md bg-orange-soft p-4 text-sm font-semibold">매물 정보를 불러오지 못했지만 결제는 이미 진행됐어요. 아래에서 승인 결과를 확인해 주세요.</p>
      {paymentStatus && <section role="status" className="rounded-md border border-green-line bg-green-soft p-4"><h2 className="font-bold">결제 결과 확인 중</h2><p className="mt-1 text-sm">{paymentStatus.nextAction}</p><p className="mt-2 text-xs text-ink-secondary">결제 번호 {paymentStatus.id} · 중복 결제를 시도하지 마세요.</p></section>}
      {error && <ErrorState error={error instanceof ApiError ? new Error(error.userMessage) : error} title="결제를 처리하지 못했어요." />}
      <button type="button" disabled={submitting} onClick={() => confirmPurchase(callbackAttempt, callbackPaymentKey!)} className="min-h-[52px] rounded-md bg-ink text-base font-bold text-surface disabled:opacity-45">{submitting ? '서버에서 승인 확인 중...' : '결제 결과 확인하기'}</button>
    </div>
  }

  if (detail.notFound) return <Navigate to="/" replace />
  if (detail.loading) return <LoadingState message="결제 정보를 불러오는 중이에요." />
  if (!listing || !detail.data) return <ErrorState error={detail.error} title="결제 정보를 불러오지 못했어요." />

  return <div className="flex w-full flex-col gap-5"><div><p className="text-xs font-bold text-brand-green">KETIT SAFE PAY</p><h1 className="sr-only">{offerId ? '제안가 안전결제' : '안전결제'}</h1></div>
    <section className={`${cardClass} flex gap-4`}>{detail.data.performance.posterUrl && <img src={detail.data.performance.posterUrl} alt="" className="aspect-[2/3] w-20 shrink-0 self-start rounded-sm object-cover" />}<div className="min-w-0 flex-1">
      {/* 회차가 여럿인 공연은 제목만으로 무엇을 사는지 알 수 없다 — 상세와 같은 일시·좌석 줄을 싣는다. */}
      <h2 className="line-clamp-2 break-words font-bold">{detail.data.performance.title}</h2>
      <dl className="mt-1 text-sm text-ink-secondary">
        <div className="flex gap-2"><dt className="shrink-0">일시</dt><dd className="min-w-0 break-words font-semibold text-ink">{sessionAt(listing.sessionStartsAt)}</dd></div>
        <div className="mt-0.5 flex gap-2"><dt className="shrink-0">좌석</dt><dd className="min-w-0 break-words font-semibold text-ink">{seatLabel(listing)}</dd></div>
        <div className="mt-0.5 flex gap-2"><dt className="shrink-0">매수</dt><dd className="min-w-0 font-semibold text-ink">전량 {listing.quantity}매</dd></div>
      </dl>
      {offerId && <p className="mt-1 text-xs font-bold text-green-deep">수락된 제안 #{offerId}</p>}</div></section>
    <section><h2 className="font-bold">전달 방법</h2><div className="mt-2 flex flex-wrap gap-2">{listing.delivery.map((method) => <button key={method} type="button" aria-pressed={selectedDelivery === method} disabled={Boolean(callbackPaymentKey)} onClick={() => { setDeliveryMethod(method); mountedAmount.current = null }} className={`min-h-11 rounded-md border px-4 text-sm font-semibold ${selectedDelivery === method ? 'border-green-deep bg-green-soft' : 'border-line bg-surface'}`}>{deliveryLabel(method)}</button>)}</div></section>
    <section className="rounded-md bg-surface p-4"><div className="flex items-end justify-between"><h2 className="font-bold">포인트</h2><button type="button" disabled={Boolean(callbackPaymentKey)} onClick={() => { setPointsUsed(maxPoints); mountedAmount.current = null }} className="min-h-11 text-sm font-bold text-green-deep">전액 사용</button></div><p className="text-xs text-ink-secondary">사용 가능 {won(maxPoints)}</p><input aria-label="사용할 포인트" type="number" min={0} max={maxPoints} step={1} disabled={Boolean(callbackPaymentKey)} value={safePoints} onChange={(event) => { setPointsUsed(Math.min(maxPoints, Math.max(0, Number(event.target.value) || 0))); mountedAmount.current = null }} className="mt-2 min-h-11 w-full rounded-md border border-line px-3" /></section>
    <dl className="rounded-md bg-surface p-4 text-sm"><div className="flex justify-between"><dt>티켓 금액</dt><dd>{won(unitPrice * listing.quantity)}</dd></div>{shippingFee > 0 && <div className="mt-2 flex justify-between"><dt>배송비</dt><dd>{won(shippingFee)}</dd></div>}<div className="mt-2 flex justify-between"><dt>플랫폼 수수료</dt><dd>0원</dd></div><div className="mt-2 flex justify-between"><dt>포인트 사용</dt><dd>-{won(safePoints)}</dd></div><div className="mt-3 flex justify-between border-t border-line pt-3 font-bold"><dt>카드 결제금액</dt><dd>{won(cardAmount)}</dd></div></dl>
    {cardAmount > 0 && !callbackPaymentKey && <section className="rounded-md bg-surface p-4"><h2 className="font-bold">결제수단</h2>
      {methodsFailed && <p role="note" className="mt-2 text-xs text-ink-secondary">등록된 카드를 불러오지 못해 새 카드로 결제합니다.</p>}
      {/* 고른 것 한 줄만 보여준다. 카드가 몇 장이든 결제 화면 높이가 변하지 않는다. */}
      {methods.length > 0 && <button type="button" onClick={() => setPicking(true)} className="mt-2 flex w-full items-center gap-3 rounded-md border border-line bg-surface p-3 text-left transition-colors duration-200 ease-out hover:bg-soft active:scale-[0.99]">
        {selectedMethod ? <CardFace issuerCode={selectedMethod.issuerCode} /> : <span aria-hidden="true" className="flex h-12 w-[76px] shrink-0 items-center justify-center rounded-sm border border-line bg-soft text-xs font-bold text-ink-secondary">새 카드</span>}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-bold text-ink">{selectedMethod ? selectedMethod.alias : '다른 카드로 결제'}</span>
          <span className="mt-0.5 block truncate text-xs text-ink-secondary">{selectedMethod ? `${issuer(selectedMethod.issuerCode).name}카드${selectedMethod.cardType ? ` ${selectedMethod.cardType}` : ''} · ${shortNumber(selectedMethod.maskedNumber)}` : '결제창에서 카드를 입력합니다'}</span>
        </span>
        <span className="shrink-0 text-sm font-bold text-brand-green">변경 ›</span>
      </button>}
      {picking && <Modal open onClose={() => setPicking(false)} title="결제수단 선택">
        <fieldset className="flex flex-col gap-2"><legend className="sr-only">결제할 카드</legend>{sourceOptions.map((option) => <label key={option.value} className={`flex min-h-[52px] cursor-pointer items-center gap-3 rounded-md border-2 px-4 py-2 text-sm ${source === option.value ? 'border-green-deep bg-green-soft font-bold text-ink' : 'border-line bg-surface font-semibold text-ink'}`}><input type="radio" name="checkout-payment-source" checked={source === option.value} onChange={() => selectSource(option.value)} className="size-5 shrink-0 accent-green-deep" />{option.method ? <CardFace issuerCode={option.method.issuerCode} /> : <span aria-hidden="true" className="flex h-12 w-[76px] shrink-0 items-center justify-center rounded-sm border border-line bg-soft text-xs font-bold text-ink-secondary">새 카드</span>}<span className="min-w-0 flex-1">{option.label}</span></label>)}</fieldset>
      </Modal>}
      {source === WIDGET && (clientKey ? <div key={cardAmount} id="toss-payment-methods" className="mt-2 min-h-24" /> : <p role="note" className="mt-2 rounded-md bg-orange-soft p-3 text-sm">토스 클라이언트 키가 설정되지 않아 실제 결제창 연동을 확인할 수 없습니다.</p>)}
      {widgetError && <ErrorState error={widgetError} title="결제창을 불러오지 못했어요." />}</section>}
    {callbackCode && <p role="alert" className="rounded-md bg-orange-soft p-4 text-sm font-semibold">{callbackMessage || '결제가 취소됐거나 실패했어요.'} 청구되지 않았으니 다시 결제할 수 있어요.</p>}
    {callbackPaymentKey && !validCallback && <p role="alert" className="rounded-md bg-orange-soft p-4 text-sm font-semibold">결제 정보가 현재 주문과 일치하지 않습니다. URL 정보만으로 주문을 확정하지 않았습니다.</p>}
    {paymentStatus && <section role="status" className="rounded-md border border-green-line bg-green-soft p-4"><h2 className="font-bold">결제 결과 확인 중</h2><p className="mt-1 text-sm">{paymentStatus.nextAction}</p><p className="mt-2 text-xs text-ink-secondary">결제 번호 {paymentStatus.id} · 중복 결제를 시도하지 마세요.</p></section>}
    {error && <ErrorState error={error instanceof ApiError ? new Error(error.userMessage) : error} title="결제를 처리하지 못했어요." />}
    {validCallback && callbackAttempt ? <button type="button" disabled={submitting} onClick={() => confirmPurchase(callbackAttempt, callbackPaymentKey!)} className="min-h-[52px] rounded-md bg-ink text-base font-bold text-surface disabled:opacity-45">{submitting ? '서버에서 승인 확인 중...' : '결제 결과 확인하기'}</button> : !callbackPaymentKey && (offerRequested && !offerPayable ? (offerLoading ? <LoadingState message="수락된 제안을 확인하는 중이에요." /> : <p role="alert" className="rounded-md bg-orange-soft p-4 text-sm font-semibold">이 제안으로는 결제할 수 없어요. 수락된 제안인지, 예약 시간이 남았는지 가격제안 목록에서 확인해 주세요.</p>) : <button type="button" disabled={submitting || (cardAmount > 0 && source === WIDGET && (!clientKey || !widget)) || (cardAmount > 0 && source === null)} onClick={startPayment} className="min-h-[52px] rounded-md bg-ink text-base font-bold text-surface disabled:cursor-not-allowed disabled:opacity-45">{submitting ? '결제창 여는 중...' : cardAmount === 0 ? '포인트로 전액 결제하기' : `${won(cardAmount)} 결제하기`}</button>)}
  </div>
}
