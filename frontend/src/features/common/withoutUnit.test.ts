import { describe, expect, it } from 'vitest'
import { withoutUnit } from './withoutUnit'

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
