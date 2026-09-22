import { renderHook, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { usePopularShelf } from './usePopularShelf'

function item(performanceId: number) {
  return {
    performanceId,
    title: `공연 ${performanceId}`,
    genre: '뮤지컬',
    venueName: '연남스페이스',
    posterUrl: null,
    startsOn: '2026-12-01',
    endsOn: '2026-12-31',
    viewerCount: 10,
    listingCount: 3,
    dutchListingCount: 0,
    lowestNormalPrice: 38000,
    lowestUnitPrice: 36689,
  }
}

const fourItems = [1, 2, 3, 4].map(item)
const fiveItems = [1, 2, 3, 4, 5].map(item)

function json(body: unknown) {
  return new Response(JSON.stringify(body), { status: 200 })
}

afterEach(() => vi.unstubAllGlobals())

describe('usePopularShelf', () => {
  it('5건 미만이어도 받은 공연을 그대로 돌려준다', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(json({ items: fourItems, windowHours: 24 }))
    vi.stubGlobal('fetch', fetchMock)

    const { result } = renderHook(() => usePopularShelf('뮤지컬'))
    await waitFor(() => expect(result.current.loading).toBe(false))

    expect(result.current.items).toHaveLength(4)
    expect(result.current.error).toBeNull()
  })

  it('5건 이상이면 그대로 돌려준다', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(json({ items: fiveItems, windowHours: 24 }))
    vi.stubGlobal('fetch', fetchMock)

    const { result } = renderHook(() => usePopularShelf('뮤지컬'))
    await waitFor(() => expect(result.current.items).toHaveLength(5))
    expect(result.current.error).toBeNull()
  })

  it('실패하면 다른 데이터로 갈아타지 않고 오류를 그대로 준다', async () => {
    const fetchMock = vi.fn().mockRejectedValueOnce(new Error('boom'))
    vi.stubGlobal('fetch', fetchMock)

    const { result } = renderHook(() => usePopularShelf('뮤지컬'))
    await waitFor(() => expect(result.current.error).not.toBeNull())

    expect(result.current.items).toHaveLength(0)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('장르 파라미터를 요청에 싣는다', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(json({ items: fiveItems, windowHours: 24 }))
    vi.stubGlobal('fetch', fetchMock)

    renderHook(() => usePopularShelf('뮤지컬'))
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())

    const url = new URL(fetchMock.mock.calls[0][0] as string, 'http://localhost')
    expect(url.searchParams.get('genre')).toBe('뮤지컬')
  })
})
