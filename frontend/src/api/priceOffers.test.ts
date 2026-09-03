import { afterEach, describe, expect, it, vi } from 'vitest'
import { priceOffersApi } from './priceOffers'

afterEach(() => vi.unstubAllGlobals())
describe('price offer HTTP contracts', () => {
  it('authenticates detail and list and uses listingVersion only on accept', async () => {
    const fetcher = vi.fn().mockImplementation(async () => new Response('{}', { status: 200 }))
    vi.stubGlobal('fetch', fetcher)
    await priceOffersApi.listing('token', 71)
    await priceOffersApi.list('token', { role: 'SELLER', listingId: 71, cursor: 'opaque+cursor' })
    await priceOffersApi.create('token', 71, 50000)
    await priceOffersApi.accept('token', 9, 12)
    await priceOffersApi.reject('token', 9)
    await priceOffersApi.withdraw('token', 9)
    expect(fetcher.mock.calls[1][0]).toBe('/api/price-offers?role=SELLER&listingId=71&cursor=opaque%2Bcursor')
    expect(JSON.parse(fetcher.mock.calls[2][1].body)).toEqual({ listingId: 71, offeredPrice: 50000 })
    expect(JSON.parse(fetcher.mock.calls[3][1].body)).toEqual({ listingVersion: 12 })
    expect(fetcher.mock.calls[4][1].body).toBeUndefined()
    expect(fetcher.mock.calls[5][1].body).toBeUndefined()
    for (const [, init] of fetcher.mock.calls) expect(new Headers(init.headers).get('Authorization')).toBe('Bearer token')
  })
})
