import { describe, expect, it } from 'vitest'
import { deliveryLabel } from './deliveryLabels'

describe('전달 방법 라벨', () => {
  it('판매 등록 폼과 같은 말을 쓰고, 옛 SHIPPING은 `배송`, 모르는 값은 그대로 보인다', () => {
    expect(['PIN', 'ONSITE', 'OTHER', 'SHIPPING'].map(deliveryLabel)).toEqual(['모바일 PIN', '현장 전달', '직접 협의', '배송'])
    expect(deliveryLabel('NEW_METHOD')).toBe('NEW_METHOD')
  })
})
