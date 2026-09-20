import { describe, expect, it } from 'vitest'
import { calculateCheckout, isMatchingCallback, type CheckoutAttempt } from './checkout'

describe('checkout contract', () => {
  it('charges the fixed 3,000 won shipping fee and the entire quantity', () => {
    expect(calculateCheckout(105_000, 2, 'SHIPPING', 0, 0)).toMatchObject({ shippingFee: 3000, totalAmount: 213_000, cardAmount: 213_000 })
  })

  it('does not add shipping for non-shipping delivery', () => {
    expect(calculateCheckout(88_000, 1, 'PIN', 0, 0).shippingFee).toBe(0)
  })

  it('caps points at the lesser of balance and order total', () => {
    expect(calculateCheckout(10_000, 1, 'PIN', 20_000, 7000)).toMatchObject({ pointsUsed: 7000, cardAmount: 3000 })
  })

  it('supports a points-only purchase without a card charge', () => {
    expect(calculateCheckout(10_000, 1, 'PIN', 10_000, 20_000).cardAmount).toBe(0)
  })

  it('accepts a callback only when server-bound attempt values match', () => {
    const attempt: CheckoutAttempt = { orderId: 'attempt-1', listingId: 5120, offerId: null, deliveryMethod: 'PIN', pointsUsed: 0, amount: 10_000, unitPrice: 10_000, source: 'widget' }
    expect(isMatchingCallback(attempt, { orderId: 'attempt-1', amount: 10_000, listingId: 5120 })).toBe(true)
    expect(isMatchingCallback(attempt, { orderId: 'forged', amount: 10_000, listingId: 5120 })).toBe(false)
  })
})
