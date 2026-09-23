import { describe, expect, it } from 'vitest'
import { canOptimizePoster, posterImageUrl, posterSrcSet, posterWidths } from './posterImageUrl'

describe('posterImageUrl', () => {
  it('원격 포스터를 폭과 형식이 명시된 프록시 주소로 바꾼다', () => {
    const url = posterImageUrl('https://www.kopis.or.kr/upload/a b.jpg', 320, 'webp')
    expect(url).toContain('/api/poster-images?')
    expect(url).toContain('width=320')
    expect(url).toContain('format=webp')
    expect(url).toContain('url=https%3A%2F%2Fwww.kopis.or.kr%2Fupload%2Fa+b.jpg')
  })

  it('로컬·data 이미지는 서버 프록시를 거치지 않는다', () => {
    expect(canOptimizePoster('/mock/poster.webp')).toBe(false)
    expect(posterImageUrl('/mock/poster.webp', 320)).toBe('/mock/poster.webp')
  })

  it('표시 폭의 2배까지만 후보를 만들고 고밀도 화면용 다음 폭 하나를 포함한다', () => {
    expect(posterWidths(120)).toEqual([96, 160, 240, 320])
    expect(posterSrcSet('https://www.kopis.or.kr/a.jpg', [160, 320], 'webp')).toContain('320w')
  })
})
