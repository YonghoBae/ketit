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
  it('401이면 세션은 갱신하되 전송을 다시 보내지는 않는다', async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ code: 'UNAUTHENTICATED' }), { status: 401 }))
    vi.stubGlobal('fetch', fetch); const refresh = vi.fn().mockResolvedValue('new'); configureAuthRefresh(refresh)
    await expect(chatApi.sendText('token', 7781, '안내'))
      .rejects.toMatchObject({ status: 401, code: 'AUTH_REFRESHED_RETRY_REQUIRED' })
    // 전송은 한 번뿐이다 — 서버 도달 여부를 알 수 없는 변경 요청을 다시 보내면 이중 전송이 된다.
    expect(fetch).toHaveBeenCalledTimes(1)
    // 갱신은 한다. 이걸 건너뛰면 만료된 세션이 복구되지 않아, 사용자가 다시 눌러도 계속 401이다.
    expect(refresh).toHaveBeenCalledTimes(1)
  })
  it('downloads private images with authorization', async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(new Blob(['image'])))
    vi.stubGlobal('fetch', fetch); await chatApi.image('token', 5510)
    expect(fetch).toHaveBeenCalledWith('/api/chat-images/5510', expect.objectContaining({ headers: { Authorization: 'Bearer token', Accept: '*/*' } }))
  })
})
