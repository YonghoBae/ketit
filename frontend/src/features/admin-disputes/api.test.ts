import { afterEach, describe, expect, it, vi } from 'vitest'
import { configureAuthRefresh } from '../../api'
import { adminDisputeApi } from './api'
import { createAdminPreview } from './preview'

afterEach(() => { vi.unstubAllGlobals(); configureAuthRefresh(null) })
describe('admin dispute HTTP contract', () => {
  it('uses only documented queue params and the server cursor', async () => {
    const page = await createAdminPreview().api.list('mock', 'OPEN')
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify(page)))
    vi.stubGlobal('fetch', fetcher)
    expect(await adminDisputeApi.list('token', 'OPEN', 'opaque')).toEqual(page)
    expect(fetcher.mock.calls[0][0]).toBe('/api/admin/disputes?status=OPEN&cursor=opaque&limit=20')
    expect(fetcher.mock.calls[0][1].headers.get('Authorization')).toBe('Bearer token')
  })
  it.each([[], { items: [{ id: 88 }], hasNext: false, nextCursor: null }, { items: [], hasNext: true, nextCursor: null }])('rejects mismatching queue instead of inventing a projection %j', async payload => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify(payload))))
    await expect(adminDisputeApi.list('token', 'OPEN')).rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
  })
  it('rejects detail without admin orderVersion', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: 88, version: 0 }))))
    await expect(adminDisputeApi.detail('token', 88)).rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
  })
  it('sends both versions, note and idempotency key without auto-refresh/replay on 401', async () => {
    const refresh = vi.fn().mockResolvedValue('new-token'); configureAuthRefresh(refresh)
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ code: 'UNAUTHENTICATED' }), { status: 401 }))
    vi.stubGlobal('fetch', fetcher)
    const body = { version: 2, orderVersion: 7, resolution: 'BUYER_WON' as const, note: '확인' }
    await expect(adminDisputeApi.resolve('token', 88, body, 'unique')).rejects.toMatchObject({ status: 401 })
    expect(fetcher).toHaveBeenCalledTimes(1); expect(refresh).not.toHaveBeenCalled()
    const [path, options] = fetcher.mock.calls[0]
    expect(path).toBe('/api/admin/disputes/88/resolve'); expect(JSON.parse(options.body)).toEqual(body)
    expect(options.headers.get('Idempotency-Key')).toBe('unique')
  })
  it('uses admin member endpoint, protected evidence and existing order endpoint', async () => {
    const fetcher = vi.fn().mockImplementation(async () => new Response('{}')); vi.stubGlobal('fetch', fetcher)
    await adminDisputeApi.user('token', 4021); await adminDisputeApi.order('token', 9088); await adminDisputeApi.evidence('token', 88, 301)
    expect(fetcher.mock.calls.map(c => c[0])).toEqual(['/api/admin/users/4021', '/api/orders/9088', '/api/disputes/88/evidence/301'])
  })
})
