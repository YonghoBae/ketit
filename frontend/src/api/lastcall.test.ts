import { afterEach, describe, expect, it, vi } from 'vitest'
import { loadLastcall, loadLastcallCalendar } from './lastcall'

const item = {
  performanceId: 3228,
  sessionId: 8801,
  sessionStartsAt: '2026-10-07T14:00:00+09:00',
  title: '현대카드 슈퍼콘서트 28, 위켄드 (The Weeknd)',
  genre: '대중음악',
  venueName: '고양종합운동장 주경기장',
  posterUrl: 'https://example.com/p.jpg',
  listingCount: 3,
  dutchListingCount: 1,
  lowestNormalPrice: 97000,
  lowestUnitPrice: 90000,
  maxDiscountRate: 31,
  viewerCount: 4,
}

const respond = (body: unknown) =>
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(
    new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } }),
  )

afterEach(() => vi.restoreAllMocks())

describe('loadLastcall', () => {
  it('쿼리에 from·to·cursor·limit을 싣는다', async () => {
    const fetchSpy = respond({ items: [item], nextCursor: null, hasNext: false })
    await loadLastcall({ from: '2026-10-01', to: '2026-10-31', cursor: 'abc', limit: 20 })
    const url = String(fetchSpy.mock.calls[0]![0])
    expect(url).toContain('/api/performances/lastcall?')
    expect(url).toContain('from=2026-10-01')
    expect(url).toContain('to=2026-10-31')
    expect(url).toContain('cursor=abc')
    expect(url).toContain('limit=20')
  })

  it('to를 생략하면 쿼리에도 없다 — 배너가 상한 없이 조회한다', async () => {
    const fetchSpy = respond({ items: [], nextCursor: null, hasNext: false })
    await loadLastcall({ from: '2026-09-22', limit: 8 })
    expect(String(fetchSpy.mock.calls[0]![0])).not.toContain('to=')
  })

  it('NORMAL 매물이 없는 회차의 최저가 null을 그대로 지킨다', async () => {
    respond({ items: [{ ...item, lowestNormalPrice: null }], nextCursor: null, hasNext: false })
    const page = await loadLastcall({ from: '2026-10-01' })
    expect(page.items[0]!.lowestNormalPrice).toBeNull()
  })

  it('필수 필드가 빠지면 INVALID_RESPONSE로 실패한다', async () => {
    const { sessionStartsAt, ...broken } = item
    respond({ items: [broken], nextCursor: null, hasNext: false })
    await expect(loadLastcall({ from: '2026-10-01' })).rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
    expect(sessionStartsAt).toBeTruthy()
  })

  it('같은 회차가 두 번 오면 INVALID_RESPONSE로 실패한다', async () => {
    respond({ items: [item, item], nextCursor: null, hasNext: false })
    await expect(loadLastcall({ from: '2026-10-01' })).rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
  })

  it('hasNext가 참인데 nextCursor가 없으면 INVALID_RESPONSE로 실패한다', async () => {
    respond({ items: [item], nextCursor: null, hasNext: true })
    await expect(loadLastcall({ from: '2026-10-01' })).rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
  })
})

describe('loadLastcallCalendar', () => {
  it('날짜별 건수를 그대로 돌려준다', async () => {
    respond({ days: [{ date: '2026-10-05', performanceCount: 1 }, { date: '2026-10-07', performanceCount: 2 }] })
    const days = await loadLastcallCalendar({ from: '2026-10-01', to: '2026-10-31' })
    expect(days).toEqual([
      { date: '2026-10-05', performanceCount: 1 },
      { date: '2026-10-07', performanceCount: 2 },
    ])
  })

  it('날짜 형식이 어긋나면 INVALID_RESPONSE로 실패한다', async () => {
    respond({ days: [{ date: '10/05/2026', performanceCount: 1 }] })
    await expect(loadLastcallCalendar({ from: '2026-10-01', to: '2026-10-31' }))
      .rejects.toMatchObject({ code: 'INVALID_RESPONSE' })
  })
})
