import { describe, expect, it } from 'vitest'
import type { AutomaticPurchase } from '../../api/commerce'
import { conditionChips, conditionRows } from './agentConditions'

const base: AutomaticPurchase = {
  id: 1, performanceId: 101, sessionId: null, maxUnitPrice: 120000, quantity: 2,
  paymentMethodId: 7, expiresAt: '2026-09-23T03:00:00+09:00', status: 'ACTIVE', version: 0,
  seatType: null, seatGrades: [], floors: [], maxFrontNumber: null, adjacentOnly: false,
  deliveryMethods: [], minSellerReviewScore: null,
  createdAt: '2026-09-23T00:00:00+09:00', orderId: null, sourceAgentId: null, payment: null,
}

describe('conditionChips', () => {
  it('가격과 매수를 맨 앞에 둔다', () => {
    expect(conditionChips(base).slice(0, 2)).toEqual(['120,000원 이하', '2매'])
  })

  it('조건이 없으면 회차만 덧붙인다', () => {
    expect(conditionChips(base)).toEqual(['120,000원 이하', '2매', '전체 회차'])
  })

  it('고른 조건만 칩이 된다', () => {
    const chips = conditionChips({
      ...base, seatType: 'RESERVED', seatGrades: ['VIP', 'R석'], floors: [1, 2],
      maxFrontNumber: 15, adjacentOnly: true, deliveryMethods: ['PIN'], minSellerReviewScore: 4,
    })
    expect(chips).toEqual([
      '120,000원 이하', '2매', '전체 회차', '지정석', 'VIP·R석', '1·2층',
      '앞번호 15 이하', '연석만', 'PIN', '★4.0 이상',
    ])
  })
})

describe('conditionRows', () => {
  it('고르지 않은 조건도 제한 없음으로 남긴다', () => {
    const rows = conditionRows(base)
    expect(rows).toContainEqual({ label: '좌석 등급', value: '제한 없음' })
    expect(rows).toContainEqual({ label: '판매자 평점', value: '제한 없음' })
  })

  it('가격과 매수는 항상 값이 있다', () => {
    const rows = conditionRows(base)
    expect(rows[0]).toEqual({ label: '장당 상한', value: '120,000원' })
    expect(rows[1]).toEqual({ label: '매수', value: '2매' })
  })

  it('연석은 매수 줄에 붙인다', () => {
    const rows = conditionRows({ ...base, adjacentOnly: true })
    expect(rows[1]).toEqual({ label: '매수', value: '2매 · 연석만' })
  })
})
