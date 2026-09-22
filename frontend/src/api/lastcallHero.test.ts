import { afterEach, describe, expect, it, vi } from 'vitest'
import { catalogApi } from './catalog'
import { loadLastcallHero } from './lastcallHero'
import type { ListingSummary, PerformanceDetail } from './types'

const now = Date.parse('2026-09-22T12:00:00+09:00')
const listing = (id: number, performanceId: number, startsAt: string, price = 10000) => ({
  listingId: id, performanceId, sessionStartsAt: startsAt, unitPrice: price,
} as ListingSummary)
const page = (items: ListingSummary[], nextCursor: string | null = null) => ({
  items, hasNext: nextCursor !== null, nextCursor, clearedSelections: [],
})

afterEach(() => vi.restoreAllMocks())

describe('loadLastcallHero', () => {
  it('가격순 다음 페이지도 비교해 시작 시각이 가까운 서로 다른 공연 5개를 고른다', async () => {
    const search = vi.spyOn(catalogApi, 'search')
      .mockResolvedValueOnce(page([
        listing(1, 1, '2026-10-01T12:00:00+09:00'),
        listing(2, 2, '2026-09-24T12:00:00+09:00'),
        listing(3, 3, '2026-09-25T12:00:00+09:00'),
        listing(4, 4, '2026-09-26T12:00:00+09:00'),
        listing(5, 5, '2026-09-27T12:00:00+09:00'),
        listing(6, 6, '2026-09-28T12:00:00+09:00'),
      ], 'next'))
      .mockResolvedValueOnce(page([
        listing(7, 7, '2026-09-22T13:00:00+09:00', 90000),
        listing(8, 1, '2026-09-23T12:00:00+09:00', 80000),
        listing(9, 1, '2026-09-23T12:00:00+09:00', 70000),
        listing(10, 8, '2026-09-22T11:00:00+09:00'),
        listing(11, 9, 'invalid'),
      ]))
    const detail = vi.spyOn(catalogApi, 'performance').mockImplementation(async (id) => ({ id } as PerformanceDetail))
    const signal = new AbortController().signal
    const result = await loadLastcallHero(signal, now)

    expect([...new Set(result.map((item) => item.performanceId))]).toEqual([7, 1, 2, 3, 4])
    expect(result.filter((item) => item.performanceId === 1).map((item) => item.listingId)).toEqual([8, 9])
    expect(search).toHaveBeenNthCalledWith(2, { dateFrom: '2026-09-22', limit: 100, cursor: 'next' }, signal)
    expect(detail).toHaveBeenCalledTimes(5)
  })

  it('결과가 없으면 포스터 정보를 요청하지 않는다', async () => {
    vi.spyOn(catalogApi, 'search').mockResolvedValue(page([]))
    const detail = vi.spyOn(catalogApi, 'performance')
    expect(await loadLastcallHero(new AbortController().signal, now)).toEqual([])
    expect(detail).not.toHaveBeenCalled()
  })

  it('다음 페이지가 실패하면 불완전한 순위를 반환하지 않는다', async () => {
    vi.spyOn(catalogApi, 'search')
      .mockResolvedValueOnce(page([listing(1, 1, '2026-10-01T12:00:00+09:00')], 'next'))
      .mockRejectedValueOnce(new Error('조회 실패'))
    await expect(loadLastcallHero(new AbortController().signal, now)).rejects.toThrow('조회 실패')
  })
})
