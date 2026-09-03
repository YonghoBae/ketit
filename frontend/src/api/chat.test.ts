import { afterEach, describe, expect, it, vi } from 'vitest'
import { chatApi } from './chat'
import { configureAuthRefresh } from './client'
afterEach(() => { vi.unstubAllGlobals(); configureAuthRefresh(null) })
function mockFetch() { const fn = vi.fn().mockResolvedValue(new Response(JSON.stringify({ messageId: 4, roomId: 7781 }), { status: 201 })); vi.stubGlobal('fetch', fn); return fn }
describe('chat REST contract', () => {
  it('sends type and text, never content or orderId', async () => {
    const fetch = mockFetch(); await chatApi.sendText('token', 7781, '안녕하세요')
    expect(fetch.mock.calls[0][0]).toBe('/api/chat-rooms/7781/messages')
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ type: 'TEXT', text: '안녕하세요' })
  })
  it('uploads JSON payload and original images together', async () => {
    const fetch = mockFetch(); const file = new File(['x'], 'ticket.png', { type: 'image/png' })
    await chatApi.sendImages('token', 7781, [file])
    const request = fetch.mock.calls[0][1]
    expect(request.body.getAll('images')).toHaveLength(1)
    expect(request.body.get('payload').type).toBe('application/json')
    expect(request.headers.has('Content-Type')).toBe(false)
    expect(request.headers.get('Authorization')).toBe('Bearer token')
  })
  it('sends cursor alongside afterMessageId for gap recovery', async () => {
    const fetch = mockFetch(); await chatApi.messages('token', 7781, { afterMessageId: 91, cursor: 'opaque' })
    expect(fetch.mock.calls[0][0]).toBe('/api/chat-rooms/7781/messages?limit=20&afterMessageId=91&cursor=opaque')
  })
  it('read explicitly includes lastReadMessageId', async () => {
    const fetch = mockFetch(); await chatApi.markRead('token', 7781, 91)
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ lastReadMessageId: 91 })
  })
  it('does not retry non-idempotent sends even on 401', async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ code: 'UNAUTHENTICATED' }), { status: 401 }))
    vi.stubGlobal('fetch', fetch); const refresh = vi.fn().mockResolvedValue('new'); configureAuthRefresh(refresh)
    await expect(chatApi.sendText('token', 7781, '안내')).rejects.toMatchObject({ status: 401 })
    expect(fetch).toHaveBeenCalledTimes(1); expect(refresh).not.toHaveBeenCalled()
  })
  it('downloads private images with authorization', async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(new Blob(['image'])))
    vi.stubGlobal('fetch', fetch); await chatApi.image('token', 5510)
    expect(fetch).toHaveBeenCalledWith('/api/chat-images/5510', expect.objectContaining({ headers: { Authorization: 'Bearer token', Accept: '*/*' } }))
  })
})
