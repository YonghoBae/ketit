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

    // 커서 필드가 없는 응답도 받는다 — 백엔드가 싣기 전에도 홈이 깨지지 않아야 한다.
    await expect(homeDutchApi.list(new AbortController().signal))
      .resolves.toEqual({ ...response, nextCursor: null, hasNext: false })
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('/api/home/dutch-listings')
    expect(new Headers(init.headers).has('Authorization')).toBe(false)
  })

  it('cursor를 주면 query에 싣고 응답의 커서를 그대로 돌려준다', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(
      JSON.stringify({ ...response, nextCursor: 'c2', hasNext: true }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)

    const page = await homeDutchApi.list(new AbortController().signal, 100, 'c1')
    expect(fetchMock.mock.calls[0]![0]).toBe('/api/home/dutch-listings?limit=100&cursor=c1')
    expect(page.nextCursor).toBe('c2')
    expect(page.hasNext).toBe(true)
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

  it('로그인 토큰이 있으면 Authorization 헤더로 보낸다 — 서버가 본인 매물을 뺀다', async () => {
    // Response 본문은 한 번만 읽힌다. 호출마다 새로 만든다.
    const fetchMock = vi.fn<typeof fetch>(async () => new Response(JSON.stringify(response), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    const signal = new AbortController().signal

    await homeDutchApi.list(signal, undefined, undefined, 'access-token')
    expect(new Headers(fetchMock.mock.calls[0]![1]!.headers).get('Authorization')).toBe('Bearer access-token')

    await homeDutchApi.list(signal)
    expect(new Headers(fetchMock.mock.calls[1]![1]!.headers).has('Authorization')).toBe(false)
  })

  it.each([
    null,
    [],
    { items: [], pricedAt: 'not-a-date' },
    { ...response, items: [{ ...response.items[0], status: 'SOLD' }] },
    { ...response, items: [response.items[0], response.items[0]] },
    { ...response, items: [{ ...response.items[0], dutch: { ...response.items[0].dutch, nextDropAt: null } }] },
    // `hasNext`와 `nextCursor !== null`이 어긋나면 화면이 같은 페이지를 무한히 다시 받는다.
    { ...response, nextCursor: null, hasNext: true },
    { ...response, nextCursor: 'abc', hasNext: false },
    { ...response, nextCursor: 'abc' },
    { ...response, hasNext: true },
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
