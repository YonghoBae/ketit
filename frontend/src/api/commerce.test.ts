import { afterEach, expect, it, vi } from 'vitest'
import { listingApi, tradeApi } from './commerce'

afterEach(() => vi.unstubAllGlobals())

it('구매 내역을 인증 사용자 기준으로 최대 100건 조회한다', async () => {
  const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ items: [], nextCursor: null, hasNext: false })))
  vi.stubGlobal('fetch', fetchMock)

  await tradeApi.orders('buyer-token', { limit: 100 })

  const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
  expect(url).toBe('/api/orders?limit=100')
  expect(new Headers(init.headers).get('Authorization')).toBe('Bearer buyer-token')
})

it('판매 관리에서 공개 매물과 숨긴 매물을 서버 필터로 구분한다', async () => {
  const fetchMock = vi.fn().mockImplementation(() => Promise.resolve(new Response(JSON.stringify({ items: [], nextCursor: null, pricedAt: '2026-09-18T12:00:00+09:00' }))))
  vi.stubGlobal('fetch', fetchMock)

  await listingApi.mine('seller-token', { deleted: false, limit: 100 })
  await listingApi.mine('seller-token', { deleted: true, limit: 100 })

  expect(fetchMock.mock.calls[0][0]).toBe('/api/listings/mine?deleted=false&limit=100')
  expect(fetchMock.mock.calls[1][0]).toBe('/api/listings/mine?deleted=true&limit=100')
})

it('판매 내역은 판매자 주문 전용 API에서 조회한다', async () => {
  const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ items: [], nextCursor: null, hasNext: false })))
  vi.stubGlobal('fetch', fetchMock)

  await tradeApi.sellerOrders('seller-token', { limit: 100 })

  const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
  expect(url).toBe('/api/seller/orders?limit=100')
  expect(new Headers(init.headers).get('Authorization')).toBe('Bearer seller-token')
})
