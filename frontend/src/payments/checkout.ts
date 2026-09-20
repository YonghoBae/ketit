export type CheckoutAttempt = {
  orderId: string
  listingId: number
  offerId: number | null
  deliveryMethod: string
  pointsUsed: number
  amount: number
  unitPrice: number
  /** 등록 카드 id, 결제위젯이면 `'widget'`. 결제 경로가 바뀌면 본문이 바뀌므로 지문에 들어간다. */
  source: number | 'widget'
}

export function calculateCheckout(unitPrice: number, quantity: number, deliveryMethod: string, requestedPoints: number, pointBalance: number) {
  const shippingFee = deliveryMethod === 'SHIPPING' ? 3000 : 0
  const totalAmount = unitPrice * quantity + shippingFee
  const maxPoints = Math.min(totalAmount, Math.max(0, pointBalance))
  const pointsUsed = Math.min(maxPoints, Math.max(0, Math.floor(requestedPoints) || 0))
  return { shippingFee, totalAmount, maxPoints, pointsUsed, cardAmount: totalAmount - pointsUsed }
}

export function isMatchingCallback(attempt: CheckoutAttempt | null, input: { orderId: string | null; amount: number; listingId: number | null }): boolean {
  return Boolean(attempt && input.orderId === attempt.orderId && input.amount === attempt.amount && input.listingId === attempt.listingId)
}
