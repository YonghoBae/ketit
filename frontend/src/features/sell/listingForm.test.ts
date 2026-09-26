import { describe, expect, it } from 'vitest'
import type { Listing, PerformanceSummary } from '../../api'
import { SHIPPING_FEE, draftFromListing, listingPayload, newListingDraft, payoutPreview, seoulInput, validateListing, sameZoneInList, withoutUnit, zoneChoices } from './listingForm'

const show: PerformanceSummary = { id: 1, title: '공연', genre: 'CONCERT', venueName: '공연장', posterUrl: null, startsOn: '2026-09-01', endsOn: '2026-10-01' }
const grades = { faceValueInputRequired: false, grades: [{ name: 'VIP', faceValue: 132000 }] }
const now = Date.parse('2026-09-02T12:00:00+09:00')
const valid = { ...newListingDraft, session: '2026-09-20T19:30', quantity: '2', floor: '1', rowNo: '12', numbers: '5, 7', seatGrade: 'VIP', price: '100000', delivery: ['PIN'] as ['PIN'], adjacent: true }
export const original: Listing = { listingId: 42, sellerId: 1, performanceId: 1, sessionId: 2, sessionStartsAt: '2026-09-20T19:30:00+09:00', type: 'NORMAL', seatType: 'RESERVED', seatGrade: 'VIP', floor: 1, zone: null, rowNo: '12', seatNumbers: [5, 7], entryNo: null, quantity: 2, sellerAttestedAdjacent: true, delivery: ['PIN'], price: 100000, faceValue: 132000, currentUnitPrice: 100000, negotiable: false, description: null, status: 'AVAILABLE', version: 7, createdAt: '2026-09-01T12:00:00+09:00', dutch: null }

describe('listing contract', () => {
  it('accepts attested non-consecutive seats and omits catalog face value', () => {
    expect(validateListing(valid, show, grades, undefined, now)).toEqual({})
    const payload = listingPayload(valid, 1, false, true, undefined, now)
    expect(payload).toMatchObject({ seatNumbers: [5, 7], sellerAttestedAdjacent: true, sessionStartsAt: '2026-09-20T19:30:00+09:00' })
    for (const key of ['faceValue', 'entryNo', 'dutch', 'version', 'shippingFee']) expect(payload).not.toHaveProperty(key)
  })
  it.each(['5a,7', '5,,7', '-5,7', '5.5,7', '5,5', '5,'])('rejects corrupt or duplicate seat numbers: %s', (numbers) => {
    expect(validateListing({ ...valid, numbers }, show, grades, undefined, now)).toHaveProperty('numbers')
  })
  /**
   * 구역명의 쉼표는 자동구매 구역 조건의 구분자다(`AP-REG-009`). 쉼표가 든 구역으로 올리면
   * 그 자리는 어떤 구매자도 조건으로 적을 수 없다(`LIST-REG-004`).
   */
  it('rejects a comma in the zone but leaves other notations alone', () => {
    expect(validateListing({ ...valid, zone: 'A,B' }, show, grades, undefined, now).zone).toMatch(/쉼표/)
    expect(validateListing({ ...valid, zone: '가'.repeat(31) }, show, grades, undefined, now).zone).toMatch(/30자/)
    // 표기 체계는 공연장 것이라 좁히지 않는다 — 좁히는 만큼 지목할 수 없는 자리가 늘어난다.
    for (const zone of ['A', '가', '201', '플로어', 'A 구역', 'A-1', '']) {
      expect(validateListing({ ...valid, zone }, show, grades, undefined, now)).not.toHaveProperty('zone')
    }
  })
  it('validates quantities, future dates, period and price units', () => {
    expect(validateListing({ ...valid, quantity: '1.5', session: '2026-08-01T19:30', price: '132001' }, show, grades, undefined, now)).toMatchObject({ quantity: expect.any(String), session: expect.any(String), price: expect.any(String) })
    expect(validateListing({ ...valid, quantity: '21', numbers: Array.from({ length: 21 }, (_, i) => String(i + 1)).join(', ') }, show, grades, undefined, now).quantity).toMatch(/20매/)
    expect(validateListing({ ...valid, session: '2026-10-02T19:30' }, show, grades, undefined, now)).toHaveProperty('session')
    expect(validateListing({ ...valid, price: '133000' }, show, grades, undefined, now)).toHaveProperty('price')
    expect(validateListing({ ...valid, delivery: [] }, show, grades, undefined, now)).toHaveProperty('delivery')
  })
  it('requires manual face value only when catalog parsing failed', () => {
    const manual = { faceValueInputRequired: true, grades: [] }
    expect(validateListing(valid, show, manual, undefined, now)).toHaveProperty('faceValue')
    const draft = { ...valid, faceValue: '132000' }
    expect(validateListing(draft, show, manual, undefined, now)).toEqual({})
    expect(listingPayload(draft, 1, true, false)).toHaveProperty('faceValue', 132000)
  })
  it('converts normal to dutch and standing without forbidden fields', () => {
    const draft = { ...valid, type: 'DUTCH' as const, seatType: 'STANDING' as const, startPrice: '100000', floorPrice: '60000', stepAmount: '501', stepIntervalMin: '1' }
    expect(validateListing(draft, show, grades, original, now)).toEqual({})
    const payload = listingPayload(draft, 1, false, true, original, now)
    expect(payload).toMatchObject({ version: 7, type: 'DUTCH', seatType: 'STANDING', entryNo: [5, 7], sellerAttestedAdjacent: false, dutch: { stepAmount: 501 } })
    for (const key of ['price', 'negotiable', 'floor', 'rowNo', 'seatNumbers', 'performanceId', 'sessionStartsAt']) expect(payload).not.toHaveProperty(key)
  })
  it('sends only changed description for available and non-available listings', () => {
    for (const status of ['AVAILABLE', 'SOLD', 'RESERVED', 'PAYMENT_PENDING', 'SUSPENDED_BY_POLICY'] as const) {
      const item = { ...original, status }
      const draft = { ...draftFromListing(item), description: '변경' }
      expect(listingPayload(draft, 1, false, false, item)).toEqual({ version: 7, description: '변경' })
    }
  })
  it('never includes existing dutch parameters on edit', () => {
    const item = { ...original, type: 'DUTCH' as const, price: null, dutch: { startPrice: 100000, floorPrice: 60000, stepAmount: 1000, stepIntervalMin: 10, startedAt: '2026-09-01T00:00:00+09:00' } }
    const payload = listingPayload({ ...draftFromListing(item), zone: 'B' }, 1, false, false, item)
    expect(payload).toEqual({ version: 7, zone: 'B' })
  })
  it('clears nullable fields explicitly and converts UTC to Korea time', () => {
    const item = { ...original, description: 'old', zone: 'A' }
    expect(listingPayload({ ...draftFromListing(item), description: '', zone: '' }, 1, false, false, item)).toEqual({ version: 7, description: null, zone: null })
    expect(seoulInput('2026-09-20T10:30:00Z')).toBe('2026-09-20T19:30')
  })
})

describe('판매자 정산 예정액', () => {
  it('상품금액 = 단가 x 매수이고 수수료는 없다 (ESCROW-AMT-001)', () => {
    const preview = payoutPreview({ ...valid, price: '100000', quantity: '2' })
    expect(preview).toMatchObject({ unitPrice: 100000, quantity: 2, productAmount: 200000, shippingFee: 0, payout: 200000 })
  })
  it('배송만 허용했을 때만 배송비를 확정한다 (ESCROW-AMT-002)', () => {
    expect(payoutPreview({ ...valid, delivery: ['SHIPPING'] })).toMatchObject({ shippingCertain: true, shippingFee: SHIPPING_FEE })
  })
  it('다른 방법도 허용하면 실제 거래방식이 주문 시점에 정해지므로 배송비를 더하지 않는다 (AP-MATCH-005)', () => {
    const preview = payoutPreview({ ...valid, delivery: ['PIN', 'SHIPPING'], price: '100000', quantity: '1' })
    expect(preview).toMatchObject({ shippingCertain: false, shippingFee: 0, payout: 100000 })
  })
  it('더치는 시작가를 기준으로 계산한다', () => {
    expect(payoutPreview({ ...valid, type: 'DUTCH', price: '', startPrice: '90000', quantity: '2' }).payout).toBe(180000)
  })
  it.each(['', '0', '-1000', 'abc'])('판매가가 아직 유효하지 않으면 0으로 둔다: %s', (price) => {
    expect(payoutPreview({ ...valid, price }).payout).toBe(0)
  })
})

describe('구역 선택지', () => {
  const used = [{ value: 'A', count: 2 }, { value: 'B', count: 1 }]
  it('공식 구역이 있으면 그것만, 없으면 매물에 쓰인 구역을 건수와 함께 준다', () => {
    expect(zoneChoices(['가', '나'], used, '')).toEqual([['가', '가'], ['나', '나']])
    expect(zoneChoices([], used, '')).toEqual([['A', 'A (2개)'], ['B', 'B (1개)']])
    expect(zoneChoices([], [], 'A')).toEqual([])
  })
  it('채워진 값이 목록에 없으면 그 값을 칩으로 덧붙인다 — 숨기면 보이지 않는 값이 제출된다', () => {
    expect(zoneChoices(['가', '나'], used, '다')).toEqual([['가', '가'], ['나', '나'], ['다', '다 · 목록에 없음']])
    expect(zoneChoices(['가', '나'], used, '가')).toHaveLength(2)
  })
})

describe('목록과 표기만 다른 구역', () => {
  const choices = [['A구역', 'A구역'], ['VIP', 'VIP']] as const
  it('공백·대소문자·끝의 구역을 무시하고 목록 값을 돌려준다', () => {
    expect(sameZoneInList('a 구역', choices)).toBe('A구역')
    expect(sameZoneInList('A', choices)).toBe('A구역')
    expect(sameZoneInList('vip', choices)).toBe('VIP')
  })
  it('목록과 똑같거나 목록에 없는 값이면 권하지 않는다', () => {
    expect(sameZoneInList('A구역', choices)).toBeNull()
    expect(sameZoneInList('B', choices)).toBeNull()
    expect(sameZoneInList('', choices)).toBeNull()
  })
})

/**
 * 자동구매 조건은 정확히 일치로 대조한다(`AP-MATCH-005`). 구매자가 `A`로 찾는 자리를 판매자가
 * `A구역`으로 올리면 서로 다른 자리가 되므로, 단위를 붙여 적으면 뗀 값을 권한다.
 */
describe('단위를 뗀 값', () => {
  it('끝의 단위를 공백과 함께 뗀다', () => {
    expect(withoutUnit('A구역', '구역')).toBe('A')
    expect(withoutUnit(' A 구역 ', '구역')).toBe('A')
    expect(withoutUnit('12열', '열')).toBe('12')
    expect(withoutUnit('가열', '열')).toBe('가')
  })
  it('단위로 끝나지 않거나 단위만 있으면 권하지 않는다', () => {
    expect(withoutUnit('플로어', '구역')).toBeNull()
    expect(withoutUnit('A', '구역')).toBeNull()
    expect(withoutUnit('구역', '구역')).toBeNull()
    expect(withoutUnit('열', '열')).toBeNull()
    expect(withoutUnit('', '열')).toBeNull()
  })
})

describe('열 표기', () => {
  it('숫자·영문·완성된 한글 열은 받고, 조합 중에 멈춘 자모는 막는다', () => {
    for (const rowNo of ['12', 'A', '가', 'VIP1']) expect(validateListing({ ...valid, rowNo }, show, grades, undefined, now)).not.toHaveProperty('rowNo')
    for (const rowNo of ['ㄹㄷ', '1ㄱ', 'ㅏ']) expect(validateListing({ ...valid, rowNo }, show, grades, undefined, now).rowNo).toBe('완성된 글자로 적어 주세요.')
  })
})
