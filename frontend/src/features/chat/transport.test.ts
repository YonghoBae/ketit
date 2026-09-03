import { afterEach, describe, expect, it, vi } from 'vitest'
import { Client } from '@stomp/stompjs'
import { connectChat } from './transport'
vi.mock('@stomp/stompjs', () => ({ Client: vi.fn(function(this: Record<string, unknown>, config: object) { Object.assign(this, config, { connected: true, subscribe: vi.fn(() => ({ unsubscribe: vi.fn() })), activate: vi.fn(), deactivate: vi.fn() }) }) }))
afterEach(() => vi.clearAllMocks())
describe('STOMP chat transport', () => {
  it('uses the backend endpoint, CONNECT header, and one authorized room subscription', () => {
    const callbacks = { connected: vi.fn(), message: vi.fn(), state: vi.fn() }
    const stop = connectChat('token', 7781, callbacks)
    const client = vi.mocked(Client).mock.instances[0]
    expect(Client).toHaveBeenCalledWith(expect.objectContaining({ brokerURL: expect.stringMatching(/\/ws-chat$/), connectHeaders: { Authorization: 'Bearer token' } }))
    client.onConnect({} as never)
    expect(client.subscribe).toHaveBeenCalledWith('/sub/chat-rooms/7781', expect.any(Function))
    const subscription = vi.mocked(client.subscribe).mock.results[0].value
    client.onConnect({} as never)
    expect(subscription.unsubscribe).toHaveBeenCalledTimes(1)
    expect(callbacks.connected).toHaveBeenCalledTimes(2)
    stop(); expect(client.deactivate).toHaveBeenCalledTimes(1)
    const callback = vi.mocked(client.subscribe).mock.calls[1][1]
    callback({ body: JSON.stringify({ eventType: 'MESSAGE_CREATED', roomId: 7781, message: { messageId: 1, senderId: 2, type: 'TEXT', text: 'late', images: [], createdAt: '2026-09-01' } }) } as never)
    expect(callbacks.message).not.toHaveBeenCalled()
  })
  it('stops after three unsuccessful attempts', () => {
    const callbacks = { connected: vi.fn(), message: vi.fn(), state: vi.fn() }
    const stop = connectChat('token', 7781, callbacks)
    const client = vi.mocked(Client).mock.instances[0]
    for (let i = 0; i < 3; i++) client.onWebSocketClose({} as never)
    expect(callbacks.state).toHaveBeenLastCalledWith('failed')
    expect(client.reconnectDelay).toBe(0)
    expect(client.deactivate).toHaveBeenCalledTimes(1); stop()
  })
  it('does not loop on an authorization ERROR frame', () => {
    const state = vi.fn(); const stop = connectChat('token', 7781, { connected: vi.fn(), message: vi.fn(), state })
    const client = vi.mocked(Client).mock.instances[0]; client.onStompError({} as never)
    expect(state).toHaveBeenLastCalledWith('failed'); expect(client.reconnectDelay).toBe(0); stop()
  })
})
