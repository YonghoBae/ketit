import { renderHook, waitFor } from '@testing-library/react'
import { act } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { usePerformanceBrowse } from './usePerformanceBrowse'

const page = {
  items: [{ id: 7, title: '아이유 콘서트' }],
  nextCursor: null,
  hasNext: false,
}

afterEach(() => vi.unstubAllGlobals())

describe('usePerformanceBrowse', () => {
  it('실패한 조회를 다시 시도할 수 있다 — 마켓 홈이 오류에서 빠져나갈 유일한 길이다', async () => {
    let failing = true
    vi.stubGlobal('fetch', vi.fn(async () =>
      failing
        ? new Response(null, { status: 503 })
        : new Response(JSON.stringify(page), { status: 200 })))

    const { result } = renderHook(() => usePerformanceBrowse('', true))
    await waitFor(() => expect(result.current.error).not.toBeNull())
    expect(result.current.items).toHaveLength(0)

    failing = false
    act(() => result.current.retry())

    await waitFor(() => expect(result.current.error).toBeNull())
    expect(result.current.items).toHaveLength(1)
  })
})
