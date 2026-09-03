import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Client } from '@stomp/stompjs'
import { useOfferUpdates } from './useOfferUpdates'

vi.mock('../../config/runtime', () => ({ USE_MOCK_API: false }))
vi.mock('@stomp/stompjs', () => ({ Client: vi.fn(function(this: Record<string, unknown>, config: unknown) { Object.assign(this, { config, subscribe: vi.fn(), activate: vi.fn(), deactivate: vi.fn() }) }) }))
afterEach(() => { vi.clearAllMocks(); vi.useRealTimers() })
describe('offer notifications', () => {
  it('authenticates STOMP, refetches on events and reconnects, disposes old subscriptions on token change', () => {
    const refresh = vi.fn()
    const { rerender, unmount } = renderHook(({ token }) => useOfferUpdates(token, '/sub/price-offers/1|/sub/price-offers/2', refresh), { initialProps: { token: 'first' } })
    const first = vi.mocked(Client).mock.instances[0]
    expect(Client).toHaveBeenCalledWith(expect.objectContaining({ connectHeaders: { Authorization: 'Bearer first' } }))
    act(() => first.onConnect({} as never))
    expect(first.subscribe).toHaveBeenCalledWith('/sub/price-offers/1', refresh)
    act(() => vi.mocked(first.subscribe).mock.calls[0][1]({} as never))
    act(() => first.onConnect({} as never))
    expect(refresh).toHaveBeenCalledTimes(3)
    rerender({ token: 'second' })
    expect(first.deactivate).toHaveBeenCalledTimes(1)
    expect(Client).toHaveBeenLastCalledWith(expect.objectContaining({ connectHeaders: { Authorization: 'Bearer second' } }))
    unmount()
    expect(vi.mocked(Client).mock.instances[1].deactivate).toHaveBeenCalledTimes(1)
  })
  it('recovers with polling and focus while no socket can be used', () => {
    vi.useFakeTimers()
    const refresh = vi.fn()
    const { unmount } = renderHook(() => useOfferUpdates(null, '', refresh))
    act(() => { vi.advanceTimersByTime(15000); window.dispatchEvent(new Event('focus')); window.dispatchEvent(new Event('online')) })
    expect(refresh).toHaveBeenCalledTimes(3)
    expect(Client).not.toHaveBeenCalled()
    unmount()
    act(() => { vi.advanceTimersByTime(15000); window.dispatchEvent(new Event('focus')) })
    expect(refresh).toHaveBeenCalledTimes(3)
  })
})
