import { afterEach, describe, expect, it, vi } from 'vitest'
import { profilesApi } from './profiles'

afterEach(() => vi.unstubAllGlobals())
const response = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })
describe('profile API boundaries', () => {
  it('requests public data without authorization and drops private fields', async () => {
    const profile = { id: 1, nickname: '판매자', reviewScore: null, encoreVibeScore: 50, sellerStatus: 'ACTIVE', sellerCancelledOrderCount: 0 }
    const fetch = vi.fn().mockResolvedValue(response({ ...profile, email: 'private@example.com', phoneNumber: '01011112222', pointBalance: 600, violations: [{ id: 1 }] }))
    vi.stubGlobal('fetch', fetch)
    expect(await profilesApi.publicProfile(1)).toEqual(profile)
    expect(fetch.mock.calls[0][0]).toBe('/api/users/1')
    expect(new Headers(fetch.mock.calls[0][1].headers).has('Authorization')).toBe(false)
  })
  it('sends nickname and version to the authenticated own endpoint', async () => {
    const fetch = vi.fn().mockResolvedValue(response({ nickname: '수정', version: 8 }))
    vi.stubGlobal('fetch', fetch)
    await profilesApi.updateMe('access-token', { nickname: '수정', version: 7 })
    const [url, init] = fetch.mock.calls[0]
    expect(url).toBe('/api/users/me')
    expect(init.method).toBe('PATCH')
    expect(JSON.parse(init.body)).toEqual({ nickname: '수정', version: 7 })
    expect(new Headers(init.headers).get('Authorization')).toBe('Bearer access-token')
  })
  it('encodes the violations cursor and sends owner credentials', async () => {
    const fetch = vi.fn().mockResolvedValue(response({ items: [], hasNext: false, nextCursor: null }))
    vi.stubGlobal('fetch', fetch)
    await profilesApi.violations('owner', 733, 'cursor+a/b=')
    const [url, init] = fetch.mock.calls[0]
    expect(url).toBe('/api/users/733/violations?limit=20&cursor=cursor%2Ba%2Fb%3D')
    expect(new Headers(init.headers).get('Authorization')).toBe('Bearer owner')
  })
})
