import { afterEach, describe, expect, it, vi } from 'vitest'
import { loadRecentListings } from './recentListings'

const normalItem = {
  listingId: 9401,
  performanceId: 301,
  performanceTitle: '예시 공연',
  posterUrl: null,
  sessionId: 401,
  sessionStartsAt: '2026-09-12T19:00:00+09:00',
  type: 'NORMAL',
  seatType: 'RESERVED',
  seatGrade: 'R',
  floor: 1,
  zone: 'A',
  rowNo: '3',
  quantity: 1,
  faceValue: 132000,
  currentUnitPrice: 100000,
  discountRate: 24,
  status: 'AVAILABLE',
  createdAt: '2026-09-07T15:20:00+09:00',
  dutch: null,
}

const dutchItem = {
  ...normalItem,
  listingId: 9402,
  type: 'DUTCH',
  dutch: { floorPrice: 60000, nextUnitPrice: 70000, nextDropAt: '2026-09-07T15:30:00+09:00' },
}

function json(body: unknown) {
  return new Response(JSON.stringify(body), { status: 200 })
}

afterEach(() => vi.unstubAllGlobals())

describe('loadRecentListings', () => {
  it('형식이 어긋난 응답은 거부한다', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(json({ items: [{ listingId: 'x' }], pricedAt: '2026-09-20T10:00:00+09:00' }))
    vi.stubGlobal('fetch', fetchMock)

    await expect(loadRecentListings()).rejects.toThrow()
  })

  it('더치가 아닌 항목은 dutch가 null이면 통과한다', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(json({ items: [normalItem], pricedAt: '2026-09-20T10:00:00+09:00' }))
    vi.stubGlobal('fetch', fetchMock)

    const page = await loadRecentListings()
    expect(page.items[0].type).toBe('NORMAL')
    expect(page.items[0].dutch).toBeNull()
  })

  it('NORMAL 항목에 dutch 키 자체가 없으면 거부한다', async () => {
    const { dutch: _dutch, ...withoutDutchKey } = normalItem
    const fetchMock = vi.fn().mockResolvedValueOnce(json({ items: [withoutDutchKey], pricedAt: '2026-09-20T10:00:00+09:00' }))
    vi.stubGlobal('fetch', fetchMock)

    await expect(loadRecentListings()).rejects.toThrow('최신 매물 응답 형식을 확인할 수 없습니다.')
  })

  it('더치 항목은 dutch 필드를 그대로 담는다', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(json({ items: [dutchItem], pricedAt: '2026-09-20T10:00:00+09:00' }))
    vi.stubGlobal('fetch', fetchMock)

    const page = await loadRecentListings()
    expect(page.items[0].type).toBe('DUTCH')
    expect(page.items[0].dutch).toEqual(dutchItem.dutch)
  })

  it('type이 NORMAL인데 dutch가 채워져 있으면 거부한다', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(json({
      items: [{ ...normalItem, dutch: dutchItem.dutch }],
      pricedAt: '2026-09-20T10:00:00+09:00',
    }))
    vi.stubGlobal('fetch', fetchMock)

    await expect(loadRecentListings()).rejects.toThrow('최신 매물 응답 형식을 확인할 수 없습니다.')
  })

  it('type이 DUTCH인데 dutch가 null이면 거부한다', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(json({
      items: [{ ...dutchItem, dutch: null }],
      pricedAt: '2026-09-20T10:00:00+09:00',
    }))
    vi.stubGlobal('fetch', fetchMock)

    await expect(loadRecentListings()).rejects.toThrow('최신 매물 응답 형식을 확인할 수 없습니다.')
  })

  it('createdAt이 날짜 형식이 아니면 거부한다', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(json({
      items: [{ ...normalItem, createdAt: 'not-a-date' }],
      pricedAt: '2026-09-20T10:00:00+09:00',
    }))
    vi.stubGlobal('fetch', fetchMock)

    await expect(loadRecentListings()).rejects.toThrow('최신 매물 응답 형식을 확인할 수 없습니다.')
  })

  it('명시한 limit과 AbortSignal만 transport에 전달한다', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(json({ items: [normalItem], pricedAt: '2026-09-20T10:00:00+09:00' }))
    vi.stubGlobal('fetch', fetchMock)
    const signal = new AbortController().signal

    await loadRecentListings(8, signal)
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('/api/home/recent-listings?limit=8')
    expect(init.signal).toBe(signal)
  })

  it('로그인 토큰이 있으면 Authorization 헤더로 보낸다 — 서버가 본인 매물을 뺀다', async () => {
    // Response 본문은 한 번만 읽힌다. 호출마다 새로 만든다.
    const fetchMock = vi.fn<typeof fetch>(async () => json({ items: [normalItem], pricedAt: '2026-09-20T10:00:00+09:00' }))
    vi.stubGlobal('fetch', fetchMock)

    await loadRecentListings(6, undefined, undefined, 'access-token')
    expect(new Headers((fetchMock.mock.calls[0] as [string, RequestInit])[1].headers).get('Authorization')).toBe('Bearer access-token')

    await loadRecentListings(6)
    expect(new Headers((fetchMock.mock.calls[1] as [string, RequestInit])[1].headers).has('Authorization')).toBe(false)
  })
})
