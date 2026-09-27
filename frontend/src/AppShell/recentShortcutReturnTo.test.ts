import { describe, expect, it } from 'vitest'
import { recentShortcutOrigin, recentShortcutReturnTo } from './recentShortcutReturnTo'

describe('recentShortcutReturnTo', () => {
  it('홈과 자동구매 화면은 최근 본 바로가기의 복귀 경로가 된다', () => {
    expect(recentShortcutOrigin('/')).toBe('/')
    expect(recentShortcutOrigin('/agents', '?tab=active')).toBe('/agents?tab=active')
    expect(recentShortcutReturnTo({ returnTo: '/agents?tab=active' })).toBe('/agents?tab=active')
  })

  it('직접 진입과 임의 경로는 기존 마이페이지 복귀를 유지한다', () => {
    expect(recentShortcutOrigin('/my/wishlist')).toBeNull()
    expect(recentShortcutReturnTo(null)).toBeNull()
    expect(recentShortcutReturnTo({ returnTo: '/my/wishlist' })).toBeNull()
    expect(recentShortcutReturnTo({ returnTo: 'https://example.com' })).toBeNull()
    expect(recentShortcutReturnTo({ returnTo: '//example.com' })).toBeNull()
  })
})
