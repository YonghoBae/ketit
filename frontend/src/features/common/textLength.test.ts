import { describe, expect, it } from 'vitest'
import { limitText } from './textLength'

describe('limitText', () => {
  it('서버 @Size와 같은 UTF-16 길이 기준으로 상한을 적용한다', () => {
    expect(limitText('가나다라', 3)).toBe('가나다')
    expect(limitText('🎫표', 2)).toBe('🎫')
  })

  it('상한 안의 값과 상한이 없는 값은 그대로 둔다', () => {
    expect(limitText('공연', 3)).toBe('공연')
    expect(limitText('공연')).toBe('공연')
  })
})
