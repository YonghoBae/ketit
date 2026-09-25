import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import RecentListingsSection, { type RecentListingsLoader } from './RecentListingsSection'
import { relativeTime } from './relativeTime'

const baseItem = {
  listingId: 1,
  performanceId: 301,
  performanceTitle: '아주 긴 테스트 공연 제목',
  posterUrl: 'https://example.com/poster.jpg',
  sessionId: 401,
  sessionStartsAt: '2026-09-20T12:00:00Z',
  type: 'NORMAL' as const,
  seatType: 'RESERVED' as const,
  seatGrade: 'VIP',
  floor: 1,
  zone: null,
  rowNo: '2',
  quantity: 2,
  faceValue: 132000,
  currentUnitPrice: 80000,
  discountRate: 39,
  status: 'AVAILABLE' as const,
  createdAt: '2026-09-21T11:56:00Z',
  dutch: null,
}

const items = Array.from({ length: 5 }, (_, index) => ({ ...baseItem, listingId: index + 1 }))
const pricedAt = '2026-09-21T12:00:00Z'

const noMore = { nextCursor: null, hasNext: false } as const
const fakeLoad: RecentListingsLoader = async () => ({ items, pricedAt, ...noMore })
const emptyLoad: RecentListingsLoader = async () => ({ items: [], pricedAt, ...noMore })

const show = (load: RecentListingsLoader | null) => render(<MemoryRouter><RecentListingsSection load={load} /></MemoryRouter>)

afterEach(() => vi.restoreAllMocks())

describe('신규 티켓', () => {
  it('다른 탭에서 돌아오면 최신 목록과 경과 시간을 다시 조회한다', async () => {
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
    const load = vi.fn<RecentListingsLoader>()
      .mockResolvedValueOnce({ items: [baseItem], pricedAt, ...noMore })
      .mockResolvedValueOnce({ items: [{ ...baseItem, listingId: 2, performanceTitle: '새로 등록된 공연' }], pricedAt: '2026-09-21T12:05:00Z', nextCursor: null, hasNext: false })
    const { unmount } = show(load)
    await screen.findByText('4분 전')
    visibility.mockReturnValue('hidden')
    fireEvent(document, new Event('visibilitychange'))
    expect(load).toHaveBeenCalledTimes(1)
    visibility.mockReturnValue('visible')
    fireEvent(document, new Event('visibilitychange'))
    expect(await screen.findByText('새로 등록된 공연')).toBeInTheDocument()
    expect(screen.getByText('9분 전')).toBeInTheDocument()
    expect(screen.queryByText(baseItem.performanceTitle)).not.toBeInTheDocument()
    expect(load).toHaveBeenCalledTimes(2)
    fireEvent(document, new Event('visibilitychange'))
    expect(load).toHaveBeenCalledTimes(2)
    unmount()
    visibility.mockReturnValue('hidden')
    fireEvent(document, new Event('visibilitychange'))
    visibility.mockReturnValue('visible')
    fireEvent(document, new Event('visibilitychange'))
    expect(load).toHaveBeenCalledTimes(2)
  })

  it('탭 복귀로 다시 불러오는 동안 보이던 카드와 가로 스크롤 위치를 지우지 않는다', async () => {
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
    const load = vi.fn<RecentListingsLoader>()
      .mockResolvedValueOnce({ items, pricedAt, ...noMore })
      .mockReturnValueOnce(new Promise(() => {}))
    const { container } = show(load)
    await screen.findAllByText('80,000원')
    const track = container.querySelector('ul')!
    track.scrollLeft = 120
    visibility.mockReturnValue('hidden')
    fireEvent(document, new Event('visibilitychange'))
    visibility.mockReturnValue('visible')
    fireEvent(document, new Event('visibilitychange'))
    expect(load).toHaveBeenCalledTimes(2)
    expect(screen.getAllByText('80,000원')).toHaveLength(5)
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    // 같은 노드가 남아야 스크롤 위치가 유지된다 — 스켈레톤으로 갈았다 되돌리면 0으로 돌아간다.
    expect(container.querySelector('ul')).toBe(track)
    expect(track.scrollLeft).toBe(120)
  })

  it('탭 복귀 재조회가 실패해도 보이던 목록을 그대로 둔다', async () => {
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
    const load = vi.fn<RecentListingsLoader>()
      .mockResolvedValueOnce({ items, pricedAt, ...noMore })
      .mockRejectedValueOnce(new Error('조회 실패'))
    show(load)
    await screen.findAllByText('80,000원')
    visibility.mockReturnValue('hidden')
    fireEvent(document, new Event('visibilitychange'))
    visibility.mockReturnValue('visible')
    fireEvent(document, new Event('visibilitychange'))
    await waitFor(() => expect(load).toHaveBeenCalledTimes(2))
    await act(async () => { await Promise.resolve() })
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getAllByText('80,000원')).toHaveLength(5)
  })

  it('첫 로드 스켈레톤은 실제 목록과 같은 2행 가로 트랙에 행 모양이다', () => {
    const { container } = show(() => new Promise(() => {}))
    expect(screen.getByRole('status')).toHaveTextContent('신규 티켓을 불러오는 중이에요.')
    // 제목 줄도 먼저 선다 — 데이터가 오는 순간 제목이 끼어들며 아래가 밀리지 않게.
    expect(screen.getByRole('heading', { name: '신규 티켓' })).toBeInTheDocument()
    const rows = screen.getAllByTestId('recent-skeleton-row')
    expect(rows).toHaveLength(6)
    const track = rows[0].parentElement!
    expect(track.className).toContain('grid-rows-2')
    expect(track.className).toContain('grid-flow-col')
    expect(track.className).toContain('overflow-x-auto')
    // 행 틀은 `ApiListingRow`와 같다 — 테두리·p-3·64px 3:4 포스터.
    expect(rows[0].className).toContain('border-line')
    expect(rows[0].className).toContain('p-3')
    expect(rows[0].querySelector('.skeleton')!.className).toContain('aspect-[3/4] w-16')
    expect(container.querySelector('.flex-col.gap-6')).toBeNull()
  })

  it('빈 목록도 탭 복귀 시 다시 조회해 새 매물을 표시한다', async () => {
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
    const load = vi.fn<RecentListingsLoader>()
      .mockResolvedValueOnce({ items: [], pricedAt, ...noMore })
      .mockResolvedValueOnce({ items: [baseItem], pricedAt, ...noMore })
    const { container } = show(load)
    await waitFor(() => expect(container).toBeEmptyDOMElement())
    visibility.mockReturnValue('hidden')
    fireEvent(document, new Event('visibilitychange'))
    visibility.mockReturnValue('visible')
    fireEvent(document, new Event('visibilitychange'))
    expect(await screen.findByText(baseItem.performanceTitle)).toBeInTheDocument()
    expect(load).toHaveBeenCalledTimes(2)
  })

  it('카드의 상대 시각은 응답의 pricedAt을 기준으로 계산한다 — 클라이언트 시계가 아니다', async () => {
    // 실제 시계를 응답의 pricedAt(2026-09-21T12:00:00Z)에서 한참 지난 미래로 돌려 둔다.
    // Date.now()를 렌더에서 썼다면 "4분 전"이 몇 년째 지난 것처럼 보였을 것이다.
    vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2099-01-01T00:00:00Z'))
    show(fakeLoad)
    await screen.findAllByText('80,000원')
    // baseItem.createdAt은 2026-09-21T11:56:00Z, pricedAt은 2026-09-21T12:00:00Z → 정확히 4분 전.
    expect(screen.getAllByText('4분 전')).toHaveLength(5)
  })
  it('등록 역순 목록을 그린다 — 더보기는 없다(검색이 PRICE_ASC로 동결돼 있어 오해를 준다)', async () => {
    show(fakeLoad)
    expect((await screen.findAllByText('80,000원')).length).toBeGreaterThan(0)
    expect(screen.getAllByRole('link', { name: /티켓 보기|매물/ })).toHaveLength(5)
    expect(screen.queryByRole('link', { name: '더보기' })).not.toBeInTheDocument()
  })

  it('2행 가로 스크롤이다 — 세로 리스트로 되돌아가지 않는다', async () => {
    // 세로 리스트로 되돌리면(`flex flex-col`) 이 셋이 전부 깨진다. 짜임이 세 조각으로
    // 나뉘어 있어 하나만 남으면 의미가 없다 — 가로로 흐르지만 1행이면 티켓링크 짜임이
    // 아니고, 2행이지만 안 넘어가면 6개 중 뒤 것을 볼 길이 없다.
    const { container } = render(<MemoryRouter><RecentListingsSection load={fakeLoad} /></MemoryRouter>)
    await screen.findAllByText('80,000원')
    const list = container.querySelector('ul')!
    expect(list.className).toContain('grid-rows-2')
    // 열 방향으로 채워야 최신순이 위→아래→오른쪽으로 읽힌다. 행 방향이면 최신 둘이 좌우로 갈린다.
    expect(list.className).toContain('grid-flow-col')
    expect(list.className).toContain('overflow-x-auto')
  })

  it('자동인하 카드와 같은 골격이다 — 테두리 있는 면, 19px 가격, 할인 배지, 절취선 없음', async () => {
    // 홈 카드가 구획마다 다른 모양이면 어느 쪽이 중요한지가 크기가 아니라 모양으로 갈린다.
    // 두 구획은 마지막 한 줄의 내용으로만 달라야 한다(저기는 `다음 가격 · countdown`).
    const { container } = render(<MemoryRouter><RecentListingsSection load={fakeLoad} /></MemoryRouter>)
    await screen.findAllByText('80,000원')
    const row = container.querySelector('ul a')!
    expect(row.className).toContain('border-line')
    expect(screen.getAllByText('80,000원')[0].className).toContain('text-[19px]')
    expect(screen.getAllByText('39% 인하')).toHaveLength(5)
    expect(screen.getAllByText('정가 132,000원')).toHaveLength(5)
    // 절취선의 노치는 16px인데 이 구획의 카드 간격은 12px·16px이라 이웃과 붙어 모래시계가 된다.
    expect(row.querySelector('[class*="repeating-linear-gradient"]')).toBeNull()
  })

  it('행 링크는 relative다 — sr-only가 스크롤러를 빠져나가 문서 폭을 늘리지 않게', async () => {
    // `sr-only`는 position:absolute다. 행이 static이면 컨테이닝 블록이 body까지 올라가
    // `overflow-x-auto`가 잘라내지 못하고, 스크롤러 밖 정지 위치에 남아 문서 폭을 늘린다.
    // 배포본에서 360px 화면의 문서가 609px이 됐고 하단 탭바까지 같이 넘쳤다.
    const { container } = render(<MemoryRouter><RecentListingsSection load={fakeLoad} /></MemoryRouter>)
    await screen.findAllByText('80,000원')
    const rows = container.querySelectorAll('ul a')
    expect(rows).toHaveLength(5)
    rows.forEach((row) => expect(row.className).toContain('relative'))
  })

  it('목록이 비면 구획을 그리지 않는다', async () => {
    const { container } = render(<MemoryRouter><RecentListingsSection load={emptyLoad} /></MemoryRouter>)
    await waitFor(() => expect(container).toBeEmptyDOMElement())
  })

  it('load가 null이면 구획을 그리지 않는다(목업 모드 게이트)', async () => {
    const { container } = show(null)
    await waitFor(() => expect(container).toBeEmptyDOMElement())
  })

  it('오류면 다시 시도 버튼을 보여주고 누르면 재조회한다', async () => {
    const load = vi.fn<RecentListingsLoader>().mockRejectedValueOnce(new Error('조회 실패')).mockResolvedValue({ items, pricedAt, ...noMore })
    show(load)
    expect(await screen.findByRole('alert')).toHaveTextContent('조회 실패')
    fireEvent.click(screen.getByRole('button', { name: '다시 시도' }))
    // 다시 시도는 사용자가 부른 조회라 첫 로드와 같은 스켈레톤을 거친다.
    expect(screen.getByRole('status')).toHaveTextContent('신규 티켓을 불러오는 중이에요.')
    expect(await screen.findAllByText('80,000원')).toHaveLength(5)
    expect(load).toHaveBeenCalledTimes(2)
  })

  describe('relativeTime 경계값', () => {
    const at = (isoDate: string, offsetMs: number) => relativeTime(isoDate, Date.parse(isoDate) + offsetMs)

    it('정확히 59분이면 59분 전이다', () => {
      expect(at('2026-09-21T11:00:00Z', 59 * 60_000)).toBe('59분 전')
    })

    it('59분 45초는 59분 전이다 — 반올림하면 1시간 전으로 거짓말한다', () => {
      expect(at('2026-09-21T11:00:00Z', 59 * 60_000 + 45_000)).toBe('59분 전')
    })

    it('정확히 60분이면 1시간 전이다', () => {
      expect(at('2026-09-21T11:00:00Z', 60 * 60_000)).toBe('1시간 전')
    })

    it('정확히 23시간이면 23시간 전이다', () => {
      expect(at('2026-09-21T11:00:00Z', 23 * 60 * 60_000)).toBe('23시간 전')
    })

    it('23시간 59분은 23시간 전이다 — 반올림하면 1일 전으로 거짓말한다', () => {
      expect(at('2026-09-21T11:00:00Z', 23 * 60 * 60_000 + 59 * 60_000)).toBe('23시간 전')
    })

    it('정확히 24시간이면 1일 전이다', () => {
      expect(at('2026-09-21T11:00:00Z', 24 * 60 * 60_000)).toBe('1일 전')
    })
  })
})
