import { afterEach, describe, expect, it, vi } from 'vitest'
import { canOptimizePoster, posterImageUrl, posterOriginalUrl, posterProxySourceUrl, posterSrcSet, posterWidths, preloadPoster } from './posterImageUrl'

afterEach(() => vi.unstubAllGlobals())

describe('posterImageUrl', () => {
  it('원격 포스터를 폭과 형식이 명시된 프록시 주소로 바꾼다', () => {
    const url = posterImageUrl('https://www.kopis.or.kr/upload/a b.jpg', 320, 'webp')
    expect(url).toContain('/api/poster-images?')
    expect(url).toContain('width=320')
    expect(url).toContain('format=webp')
    expect(url).toContain('url=http%3A%2F%2Fwww.kopis.or.kr%2Fupload%2Fa+b.jpg')
  })

  it('로컬·data 이미지는 서버 프록시를 거치지 않는다', () => {
    expect(canOptimizePoster('/mock/poster.webp')).toBe(false)
    expect(posterImageUrl('/mock/poster.webp', 320)).toBe('/mock/poster.webp')
  })

  it('KOPIS HTTP 원본은 HTTPS로 승격한다', () => {
    expect(posterOriginalUrl('http://www.kopis.or.kr/upload/a.jpg')).toBe(
      'https://www.kopis.or.kr/upload/a.jpg',
    )
  })

  it('KOPIS 프록시 다운로드 주소는 배포 서버와 호환되는 HTTP를 사용한다', () => {
    expect(posterProxySourceUrl('https://www.kopis.or.kr/upload/a.jpg')).toBe(
      'http://www.kopis.or.kr/upload/a.jpg',
    )
  })

  it('표시 폭의 2배까지만 후보를 만들고 고밀도 화면용 다음 폭 하나를 포함한다', () => {
    expect(posterWidths(120)).toEqual([96, 160, 240, 320])
    expect(posterSrcSet('https://www.kopis.or.kr/a.jpg', [160, 320], 'webp')).toContain('320w')
  })

  it('배너 데이터가 도착하면 중앙 최적화 이미지를 높은 우선순위로 미리 요청한다', () => {
    const created: Record<string, string>[] = []
    class ImageStub {
      fetchPriority = ''
      decoding = ''
      sizes = ''
      srcset = ''
      src = ''
      onload: (() => void) | null = null
      onerror: (() => void) | null = null
      constructor() { created.push(this as unknown as Record<string, string>) }
    }
    vi.stubGlobal('Image', ImageStub)

    preloadPoster('https://www.kopis.or.kr/upload/preload-test.jpg')

    expect(created).toHaveLength(1)
    expect(created[0].fetchPriority).toBe('high')
    expect(created[0].srcset).toContain('format=jpeg')
    expect(created[0].src).toContain('width=640')
  })
})
