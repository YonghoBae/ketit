import { describe, expect, it } from 'vitest'
import { isMobileTabActive, isNavActive } from './navActive'

describe('isMobileTabActive', () => {
  it.each(['/lastcall', '/ranking', '/dutch', '/recent'])('keeps the home tab active on the home full view %s', (pathname) => {
    expect(isMobileTabActive('/', pathname)).toBe(true)
    expect(isMobileTabActive('/agents', pathname)).toBe(false)
  })

  it('does not treat other screens or sub paths as home', () => {
    expect(isMobileTabActive('/', '/search')).toBe(false)
    expect(isMobileTabActive('/', '/ranking/extra')).toBe(false)
  })

  it('leaves the shared desktop rule unchanged', () => {
    expect(isNavActive('/', '/ranking')).toBe(false)
    expect(isNavActive('/', '/lastcall')).toBe(false)
    expect(isMobileTabActive('/my', '/trade/1')).toBe(true)
  })
})
