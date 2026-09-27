import { describe, expect, it } from 'vitest'
import { filtersFromParams, toSearchParams } from './filterParams'

describe('filterParams', () => {
  it('조건을 URL로 적었다가 그대로 되읽는다', () => {
    const filters = {
      genres: ['연극', '뮤지컬'], dateFrom: '2026-09-20', dateTo: '2026-09-21', time: 'EVENING' as const,
      seatGrades: ['VIP'], floors: [1, 2], zones: ['A,B'], quantity: 2, maxFrontNumber: 10,
      adjacentOnly: true, deliveryMethods: ['PIN'],
    }
    const params = toSearchParams('아이유', filters)
    expect(params.get('q')).toBe('아이유')
    // 구역은 직접 입력한 글자라 쉼표가 들어갈 수 있다. 쉼표로 잇지 않아야 한 값으로 돌아온다.
    expect(filtersFromParams(params)).toEqual(filters)
  })

  it('비어 있거나 거짓인 조건은 적지 않는다', () => {
    expect(toSearchParams('', { genres: [], adjacentOnly: false, quantity: undefined }).toString()).toBe('')
  })

  it('알 수 없는 키와 형식에 맞지 않는 값은 조용히 버린다', () => {
    const params = new URLSearchParams(
      'dateFrom=어제&time=NIGHT&floors=abc&floors=2&quantity=0&maxFrontNumber=-3&adjacentOnly=1&genres=&sort=PRICE_DESC&cursor=x&keyword=y&foo=bar')
    expect(filtersFromParams(params)).toEqual({ floors: [2] })
  })
})
