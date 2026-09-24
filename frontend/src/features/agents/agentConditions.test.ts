import { describe, expect, it } from 'vitest'
import type { AutomaticPurchase } from '../../api/commerce'
import { conditionChips, conditionRows, parseZones } from './agentConditions'

const base: AutomaticPurchase = {
  id: 1, performanceId: 101, sessionId: null, maxUnitPrice: 120000, quantity: 2,
  paymentMethodId: 7, expiresAt: '2026-09-23T03:00:00+09:00', status: 'ACTIVE', version: 0,
  seatType: null, seatGrades: [], minFloor: null, maxFloor: null, zones: [], minRowNo: null, maxRowNo: null, minFrontNumber: null, maxFrontNumber: null, adjacentOnly: false,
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

  it('회차는 DB id가 아니라 일시로 적고, 일시를 모르면 지정 회차라고만 적는다', () => {
    const picked = { ...base, sessionId: 733 }
    expect(conditionChips(picked, '2026-10-11T18:42:00+09:00')[2]).toBe('10. 11. (일) 오후 6:42')
    expect(conditionChips(picked)[2]).toBe('지정 회차')
    expect(conditionRows(picked, '2026-10-11T18:42:00+09:00').find((row) => row.label === '회차')?.value).toBe('10월 11일 (일) 오후 6:42')
    expect([...conditionChips(picked), ...conditionRows(picked).map((row) => row.value)].join(' ')).not.toMatch(/#733/)
  })

  it('고른 조건만 칩이 된다', () => {
    const chips = conditionChips({
      ...base, seatType: 'RESERVED', seatGrades: ['VIP', 'R석'], minFloor: 1, maxFloor: 2,
      maxFrontNumber: 15, adjacentOnly: true, deliveryMethods: ['PIN'], minSellerReviewScore: 4,
    })
    expect(chips).toEqual([
      '120,000원 이하', '2매', '전체 회차', '지정석', 'VIP·R석', '1~2층',
      '앞번호 15 이하', '연석만', 'PIN', '★4.0 이상',
    ])
  })

  // 층을 `1~3층`으로 적는 것과 같은 접미사 꼴이다. 한쪽만 거는 경우가 흔해 세 모양을 다 본다.
  it('열 범위는 접미사 꼴로 적는다', () => {
    const chipOf = (agent: Partial<AutomaticPurchase>) => conditionChips({ ...base, ...agent }).at(-1)
    expect(chipOf({ minRowNo: 3, maxRowNo: 12 })).toBe('3~12열')
    expect(chipOf({ minRowNo: 3 })).toBe('3열 이상')
    expect(chipOf({ maxRowNo: 12 })).toBe('12열 이하')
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

  it('열 줄은 안 걸었어도 제한 없음으로 남는다', () => {
    expect(conditionRows(base)).toContainEqual({ label: '열', value: '제한 없음' })
    expect(conditionRows({ ...base, minRowNo: 3 })).toContainEqual({ label: '열', value: '3열 이상' })
  })
})

/**
 * 후보가 없는 공연에서 직접 적은 구역(`AP-REG-009`). 앞뒤 공백만 없애고 빈 조각·중복을 버린다.
 * 가운데 공백·대소문자를 손대지 않는 것이 규칙의 핵심이다 — 매칭이 정확히 일치라, 더 다듬으면
 * 판매자가 실제로 저장한 문자열과 어긋나 오히려 안 잡힌다.
 */
describe('parseZones', () => {
  it('앞뒤 공백만 없애고 빈 조각과 중복을 버린다', () => {
    expect(parseZones(' A 구역 , , b구역 ,A 구역')).toEqual(['A 구역', 'b구역'])
  })

  it('대소문자가 다르면 다른 값이다', () => {
    expect(parseZones('A구역, a구역')).toEqual(['A구역', 'a구역'])
  })

  it('비어 있으면 제한 없음이다', () => {
    expect(parseZones('')).toEqual([])
    expect(parseZones(' , , ')).toEqual([])
  })
})
