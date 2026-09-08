import { afterEach, describe, expect, it, vi } from 'vitest'
import { homeDutchApi, mapHomeDutchPage } from './homeDutch'

const response = {
  items: [{
    listingId: 9301,
    performanceId: 301,
    performanceTitle: '예시 공연',
    posterUrl: null,
    sessionId: 401,
    sessionStartsAt: '2026-09-12T19:00:00+09:00',
    type: 'DUTCH',
    seatType: 'RESERVED',
    seatGrade: 'R',
    floor: 1,
    zone: 'A',
    rowNo: '3',
    quantity: 2,
    faceValue: 132000,
    currentUnitPrice: 80000,
    discountRate: 39,
    status: 'AVAILABLE',
    dutch: { floorPrice: 60000, nextUnitPrice: 70000, nextDropAt: '2026-09-07T15:30:00+09:00' },
  }],
  pricedAt: '2026-09-07T15:25:00+09:00',
}

afterEach(() => vi.unstubAllGlobals())

describe('homeDutchApi', () => {
  it('공개 기본 조회에는 query와 Authorization을 붙이지 않는다', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(response), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)

    await expect(homeDutchApi.list(new AbortController().signal)).resolves.toEqual(response)
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('/api/home/dutch-listings')
    expect(new Headers(init.headers).has('Authorization')).toBe(false)
  })

  it('명시한 limit과 AbortSignal만 transport에 전달한다', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(response), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    const signal = new AbortController().signal

    await homeDutchApi.list(signal, 12)
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('/api/home/dutch-listings?limit=12')
    expect(init.signal).toBe(signal)
  })

  it.each([
    null,
    [],
    { items: [], pricedAt: 'not-a-date' },
    { ...response, items: [{ ...response.items[0], status: 'SOLD' }] },
    { ...response, items: [response.items[0], response.items[0]] },
    { ...response, items: [{ ...response.items[0], dutch: { ...response.items[0].dutch, nextDropAt: null } }] },
  ])('잘못된 production 응답을 preview 값으로 보완하지 않고 거부한다', (value) => {
    expect(() => mapHomeDutchPage(value)).toThrow('홈 티켓 응답 형식을 확인할 수 없습니다.')
  })

  it('401과 네트워크 오류를 기존 공통 오류로 전달한다', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ code: 'UNAUTHENTICATED', message: '잘못된 토큰' }), { status: 401 }))
      .mockRejectedValueOnce(new TypeError('network'))
    vi.stubGlobal('fetch', fetchMock)
    const signal = new AbortController().signal

    await expect(homeDutchApi.list(signal)).rejects.toMatchObject({ status: 401, code: 'UNAUTHENTICATED' })
    await expect(homeDutchApi.list(signal)).rejects.toMatchObject({ status: 0, code: 'NETWORK_ERROR' })
  })
})
