import { afterEach, expect, it, vi } from 'vitest'
import { pointsApi } from './points'
afterEach(() => vi.unstubAllGlobals())
it('reads balance from own profile and uses an encoded cursor without write headers', async () => {
  const fetcher = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ pointBalance: 1234 }))).mockResolvedValueOnce(new Response(JSON.stringify({ items: [], nextCursor: null, hasNext: false })))
  vi.stubGlobal('fetch', fetcher)
  expect(await pointsApi.balance('owner')).toBe(1234)
  await pointsApi.list('owner', 'next+/=')
  expect(fetcher.mock.calls[0][0]).toBe('/api/users/me')
  expect(fetcher.mock.calls[1][0]).toBe('/api/users/me/points?limit=20&cursor=next%2B%2F%3D')
  for (const [, init] of fetcher.mock.calls) {
    expect(new Headers(init.headers).get('Authorization')).toBe('Bearer owner')
    expect(new Headers(init.headers).has('Idempotency-Key')).toBe(false)
    expect(init.body).toBeUndefined()
  }
})
