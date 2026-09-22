import { afterEach, describe, expect, it, vi } from 'vitest'
import { catalogApi, genreLabel } from './catalog'

const item = {
  performanceId: 7,
  title: '황세현 첫번째 단독 콘서트',
  genre: '대중음악',
  venueName: '연남스페이스',
  posterUrl: null,
  startsOn: '2026-12-01',
  endsOn: '2026-12-31',
  viewerCount: 90,
  listingCount: 12,
  dutchListingCount: 3,
  lowestNormalPrice: 38000,
  lowestUnitPrice: 36689,
}

function json(body: unknown) {
  return new Response(JSON.stringify(body), { status: 200 })
}

afterEach(() => vi.unstubAllGlobals())

describe('catalogApi.popularPerformances', () => {
  it('형식이 맞는 응답은 그대로 통과한다', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(json({ items: [item], windowHours: 24 }))
    vi.stubGlobal('fetch', fetchMock)

    const page = await catalogApi.popularPerformances()
    expect(page).toEqual({ items: [item], windowHours: 24 })
  })

  it('lowestNormalPrice가 null이어도 통과한다', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(json({ items: [{ ...item, lowestNormalPrice: null }], windowHours: 24 }))
    vi.stubGlobal('fetch', fetchMock)

    const page = await catalogApi.popularPerformances()
    expect(page.items[0].lowestNormalPrice).toBeNull()
  })

  it('venueName이 null이어도 통과한다', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(json({ items: [{ ...item, venueName: null }], windowHours: 24 }))
    vi.stubGlobal('fetch', fetchMock)

    const page = await catalogApi.popularPerformances()
    expect(page.items[0].venueName).toBeNull()
  })

  it.each([
    ['응답이 배열', []],
    ['windowHours가 숫자가 아님', { items: [], windowHours: 'not-a-number' }],
    ['performanceId가 숫자가 아님', { items: [{ ...item, performanceId: 'not-a-number' }], windowHours: 24 }],
    ['genre가 문자열이 아님', { items: [{ ...item, genre: 1 }], windowHours: 24 }],
    ['venueName이 문자열도 null도 아님', { items: [{ ...item, venueName: 1 }], windowHours: 24 }],
    ['startsOn이 날짜 형식이 아님', { items: [{ ...item, startsOn: 'not-a-date' }], windowHours: 24 }],
    ['startsOn이 null', { items: [{ ...item, startsOn: null }], windowHours: 24 }],
    ['endsOn이 문자열이 아님', { items: [{ ...item, endsOn: 1 }], windowHours: 24 }],
    ['endsOn이 null', { items: [{ ...item, endsOn: null }], windowHours: 24 }],
    ['viewerCount가 숫자가 아님', { items: [{ ...item, viewerCount: 'x' }], windowHours: 24 }],
    ['listingCount가 정수가 아님', { items: [{ ...item, listingCount: 1.5 }], windowHours: 24 }],
    ['dutchListingCount가 null', { items: [{ ...item, dutchListingCount: null }], windowHours: 24 }],
    ['lowestNormalPrice가 숫자도 null도 아님', { items: [{ ...item, lowestNormalPrice: 'free' }], windowHours: 24 }],
    ['lowestUnitPrice가 null', { items: [{ ...item, lowestUnitPrice: null }], windowHours: 24 }],
  ])('형식이 어긋난 응답은 거부한다 — %s', async (_name, value) => {
    const fetchMock = vi.fn().mockResolvedValueOnce(json(value))
    vi.stubGlobal('fetch', fetchMock)

    await expect(catalogApi.popularPerformances()).rejects.toThrow('인기 공연 응답 형식을 확인할 수 없습니다.')
  })
})

describe('genreLabel', () => {
  it('대중음악을 화면에서만 콘서트로 부른다', () => {
    expect(genreLabel('대중음악')).toBe('콘서트')
    // 값은 절대 건드리지 않는다 — 서버에 `콘서트`를 보내면 KOPIS에 없는 장르라 0건이 된다.
    // 이 함수가 값까지 바꾸도록 잘못 쓰이면 호출부가 `콘서트`를 필터로 보내게 되므로,
    // 매핑 대상이 아닌 장르가 그대로 통과하는지도 같이 못박는다.
    expect(genreLabel('뮤지컬')).toBe('뮤지컬')
    expect(genreLabel('서양음악(클래식)')).toBe('서양음악(클래식)')
    expect(genreLabel('콘서트')).toBe('콘서트')
  })
})
