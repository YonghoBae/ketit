import { describe, expect, it } from 'vitest'
import type { OrderStatus } from '../../data/mockData'
import { isClosedOrder } from './derive'

describe('isClosedOrder', () => {
  // ERD §3 order 상태 전이표에서 나가는 전이가 없는 상태만 `지난 거래`다.
  const cases: [OrderStatus, boolean][] = [
    ['PAID', false],
    ['TICKET_SENT', false],
    ['DISPUTED', false],
    ['REFUND_PENDING', false],
    ['CONFIRMED', true],
    ['CANCELLED', true],
    ['REFUNDED', true],
  ]
  it.each(cases)('%s → 지난 거래 %s', (status, closed) => {
    expect(isClosedOrder(status)).toBe(closed)
  })
})
