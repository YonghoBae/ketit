import { describe, expect, it, vi } from 'vitest'
import { clearChunkRecoveryMarker, recoverChunkLoad } from './chunkRecovery'

describe('chunk recovery', () => {
  it('reloads once when a stale lazy chunk cannot be loaded', () => {
    const event = new Event('vite:preloadError', { cancelable: true })
    const storage = new Map<string, string>()
    const session = {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
    }
    const reload = vi.fn()

    expect(recoverChunkLoad(event, 'https://ketit.test/notifications', session, reload)).toBe(true)
    expect(event.defaultPrevented).toBe(true)
    expect(reload).toHaveBeenCalledTimes(1)

    expect(recoverChunkLoad(new Event('vite:preloadError'), 'https://ketit.test/notifications', session, reload)).toBe(false)
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('clears the marker after the new app renders successfully', () => {
    const removeItem = vi.fn()
    clearChunkRecoveryMarker({ removeItem })
    expect(removeItem).toHaveBeenCalledWith('ketit.chunk-recovery-url')
  })
})

