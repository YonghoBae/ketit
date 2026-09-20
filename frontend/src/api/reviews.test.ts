import { afterEach, expect, it, vi } from 'vitest'
import { reviewsApi } from './reviews'
afterEach(() => vi.unstubAllGlobals())
it('creates a review with only score/comment and authorization', async () => {
  const fetch = vi.fn().mockResolvedValue(new Response('{}', { status: 201 }))
  vi.stubGlobal('fetch', fetch)
  await reviewsApi.create('buyer', 9107, { score: 3 })
  const [url, init] = fetch.mock.calls[0]
  expect(url).toBe('/api/orders/9107/reviews'); expect(init.method).toBe('POST')
  expect(JSON.parse(init.body)).toEqual({ score: 3 })
  const headers = new Headers(init.headers)
  expect(headers.get('Authorization')).toBe('Bearer buyer'); expect(headers.has('Idempotency-Key')).toBe(false)
})
it('reads public reviews without credentials and encodes opaque cursors', async () => {
  const fetch = vi.fn().mockResolvedValue(new Response('{}'))
  vi.stubGlobal('fetch', fetch)
  await reviewsApi.list(733, 'a+/=')
  expect(fetch.mock.calls[0][0]).toBe('/api/users/733/reviews?limit=20&cursor=a%2B%2F%3D')
  expect(new Headers(fetch.mock.calls[0][1].headers).has('Authorization')).toBe(false)
})
it('queries only the authenticated buyer confirmed-order collection', async () => {
  const fetch = vi.fn().mockResolvedValue(new Response('{}'))
  vi.stubGlobal('fetch', fetch); await reviewsApi.orders('buyer')
  expect(fetch.mock.calls[0][0]).toBe('/api/orders?status=CONFIRMED&limit=20')
  expect(new Headers(fetch.mock.calls[0][1].headers).get('Authorization')).toBe('Bearer buyer')
})
