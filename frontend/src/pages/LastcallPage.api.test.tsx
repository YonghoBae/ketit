import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as lastcall from '../api/lastcall'
import { StoreProvider } from '../data/store'
import LastcallPage from './LastcallPage'

vi.mock('../config/runtime', () => ({ USE_REAL_API: true, USE_MOCK_API: false }))

/**
 * 임박 공연 목록 한 줄. 단위는 매물이 아니라 공연×회차다(`PERF-LAST-001`). 값은 Task 6
 * 테스트의 `item` 헬퍼에서 그대로 옮겼다 — 태스크를 순서대로 읽지 않는 사람이 있다.
 */
const row = (sessionId: number, startsAt: string, title: string) => ({
  performanceId: 100 + sessionId, sessionId, sessionStartsAt: startsAt, title, genre: '연극',
  venueName: '소극장', posterUrl: null, listingCount: 1, dutchListingCount: 0, lowestNormalPrice: 30000,
  lowestUnitPrice: 30000, maxDiscountRate: 0, viewerCount: 0,
})

const emptyPage = { items: [], nextCursor: null, hasNext: false }

/**
 * 목록 보기는 "오늘부터 7일"이라 기대값이 실행 날짜에 달려 있다. 시계를 고정하는 대신
 * 화면과 같은 방식(서울 기준)으로 기대값을 계산한다 — `vi.setSystemTime`은 가짜 타이머를
 * 요구해서 testing-library의 비동기 대기와 얽힌다.
 */
const kstDay = (offset: number) => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(new Date(Date.now() + offset * 86_400_000))
const kstToday = () => kstDay(0)

function LocationProbe() {
  return <output data-testid="location">{useLocation().search}</output>
}

function renderPage(path = '/lastcall?view=list&date=2027-01-01') {
  return render(<StoreProvider><MemoryRouter initialEntries={[path]}><LocationProbe /><LastcallPage /></MemoryRouter></StoreProvider>)
}

afterEach(() => vi.restoreAllMocks())

describe('임박 공연 — 전용 엔드포인트', () => {
  it('달력 칸 숫자는 달력 API가 준 값이고 목록은 고른 하루만 조회한다', async () => {
    const calendar = vi.spyOn(lastcall, 'loadLastcallCalendar')
      .mockResolvedValue([{ date: '2026-10-07', performanceCount: 12 }])
    // 목록이 빈 응답인데도 칸에 12가 서야 한다 — 칸 숫자를 목록에서 세지 않는다는 뜻이다.
    const list = vi.spyOn(lastcall, 'loadLastcall').mockResolvedValue(emptyPage)
    renderPage('/lastcall?view=calendar&date=2026-10-07')

    await waitFor(() => expect(calendar).toHaveBeenCalled())
    const params = calendar.mock.calls[0]![0]
    expect(params.from).toMatch(/^\d{4}-\d{2}-01$/)
    expect(params.to).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(await screen.findByText('12개')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '10월 7일, 임박 공연 12개' })).toHaveAttribute('aria-pressed', 'true')
    // 목록은 달 전체를 빌려 오지 않는다. 예전에는 `limit=100` 한 번으로 한 달을 받아
    // 날짜로 묶어 셌고, 그 검색이 가격순이라 10월 1,303행 중 100행만 들어왔다.
    await waitFor(() => expect(list).toHaveBeenCalled())
    for (const [only] of list.mock.calls) expect(only).toMatchObject({ from: '2026-10-07', to: '2026-10-07' })
  })

  it('날짜를 고르면 그 하루만 목록으로 조회한다', async () => {
    vi.spyOn(lastcall, 'loadLastcallCalendar')
      .mockResolvedValue([{ date: '2026-10-07', performanceCount: 1 }])
    const list = vi.spyOn(lastcall, 'loadLastcall').mockResolvedValue(emptyPage)
    renderPage('/lastcall?date=2026-10-07')

    await waitFor(() => expect(list).toHaveBeenCalled())
    expect(list.mock.calls[0]![0]).toMatchObject({ from: '2026-10-07', to: '2026-10-07' })
  })

  it('하루가 한 페이지를 넘으면 누르지 않아도 끝까지 이어 받는다', async () => {
    vi.spyOn(lastcall, 'loadLastcallCalendar').mockResolvedValue([])
    const first = { items: [row(1, '2026-10-07T14:00:00+09:00', '첫 회차')], nextCursor: 'c1', hasNext: true }
    const second = { items: [row(2, '2026-10-07T19:00:00+09:00', '가운데 회차')], nextCursor: 'c2', hasNext: true }
    const third = { items: [row(3, '2026-10-07T20:00:00+09:00', '마지막 회차')], nextCursor: null, hasNext: false }
    const list = vi.spyOn(lastcall, 'loadLastcall')
      .mockResolvedValueOnce(first).mockResolvedValueOnce(second).mockResolvedValueOnce(third)
    renderPage('/lastcall?date=2026-10-07')

    // 세 페이지가 클릭 없이 다 붙는다. 머리글 `공연 N개`는 달력 API가 준 하루 전체 수라,
    // 한 페이지만 그리면 그 숫자와 카드 수가 어긋난 채로 남는다.
    expect(await screen.findByText('마지막 회차')).toBeInTheDocument()
    expect(screen.getByText('첫 회차')).toBeInTheDocument()
    expect(screen.getByText('가운데 회차')).toBeInTheDocument()
    expect(list.mock.calls.map(([only]) => only.cursor)).toEqual([undefined, 'c1', 'c2'])
    // 커서가 마르면 멈춘다 — 같은 페이지를 다시 부르면 안 된다.
    expect(list).toHaveBeenCalledTimes(3)
    expect(screen.queryByRole('button', { name: '더보기' })).not.toBeInTheDocument()
    expect(screen.queryByText('남은 공연을 불러오는 중이에요.')).not.toBeInTheDocument()
  })

  it('한 시각 구간은 인기순, 같으면 할인율순으로 10장을 보이고 나머지는 펼친다', async () => {
    // 12개 회차가 모두 19:30. 할인율은 id가 커질수록 높고, 3·4는 할인율이 같아 매물 수로 가른다.
    // 공연 1은 할인율이 가장 낮지만 조회 회원이 있어 맨 앞에 온다 — 위켄드가 26번째로 밀렸던 회귀.
    const rows = Array.from({ length: 12 }, (_, index) => ({
      ...row(index + 1, '2026-10-07T19:30:00+09:00', `공연 ${index + 1}`),
      maxDiscountRate: index === 3 ? 2 : index,
      listingCount: index === 3 ? 5 : 1,
      viewerCount: index === 0 ? 3 : 0,
    }))
    vi.spyOn(lastcall, 'loadLastcallCalendar').mockResolvedValue([{ date: '2026-10-07', performanceCount: 12 }])
    vi.spyOn(lastcall, 'loadLastcall').mockResolvedValue({ items: rows, nextCursor: null, hasNext: false })
    const user = userEvent.setup()
    renderPage('/lastcall?view=calendar&date=2026-10-07')

    const slot = await screen.findByRole('list', { name: '19:30 시작 공연 12개' })
    const titles = () => within(slot).getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)
    // 조회 회원이 있는 공연 1이 먼저, 나머지는 할인율 11 → 1. 같은 2%인 공연 4(매물 5건)가 공연 3보다 앞선다.
    expect(titles()).toEqual(['공연 1', '공연 12', '공연 11', '공연 10', '공연 9', '공연 8', '공연 7', '공연 6', '공연 5', '공연 4'])
    await user.click(screen.getByRole('button', { name: '나머지 2개 보기' }))
    expect(titles()).toHaveLength(12)
    expect(titles().slice(-2)).toEqual(['공연 3', '공연 2'])
    expect(screen.getByRole('button', { name: '접기' })).toHaveAttribute('aria-expanded', 'true')
  })

  it('고른 하루를 시각 구간으로 묶고 회차 카드로 그린다', async () => {
    vi.spyOn(lastcall, 'loadLastcallCalendar').mockResolvedValue([{ date: '2026-10-07', performanceCount: 3 }])
    vi.spyOn(lastcall, 'loadLastcall').mockResolvedValue({
      items: [
        row(1, '2026-10-07T14:30:00+09:00', '나의 PS 파트너'),
        row(2, '2026-10-07T14:30:00+09:00', '사춘기 메들리'),
        row(3, '2026-10-07T19:30:00+09:00', '연극 라면에 파송송'),
      ],
      nextCursor: null,
      hasNext: false,
    })
    renderPage('/lastcall?view=calendar&date=2026-10-07')

    const selected = await screen.findByRole('region', { name: /10월 7일 \(/ })
    expect(within(selected).getAllByRole('region').map((group) => group.getAttribute('aria-label')))
      .toEqual(['14:30 시작', '19:30 시작'])
    expect(within(selected).getAllByRole('list').map((list) => list.getAttribute('aria-label')))
      .toEqual(['14:30 시작 공연 2개', '19:30 시작 공연 1개'])
    // 행 수가 곧 카드 수다. 서버가 이미 회차 단위로 접어 주므로 프론트가 다시 접지 않는다.
    expect(within(selected).getByText('공연 3개')).toBeInTheDocument()
    expect(within(selected).getByText('나의 PS 파트너')).toBeInTheDocument()
    // 카드는 매물이 몇 건이든 공연 상세로 보낸다(`LastcallSessionCard`).
    expect(within(selected).getAllByRole('link').map((link) => link.getAttribute('href')))
      .toEqual(['/performances/101', '/performances/102', '/performances/103'])
  })

  it('구간은 카드가 한 장이어도 같은 캐러셀에 들어간다', async () => {
    vi.spyOn(lastcall, 'loadLastcallCalendar').mockResolvedValue([])
    vi.spyOn(lastcall, 'loadLastcall').mockResolvedValue({
      items: [
        row(11, '2027-01-20T19:30:00+09:00', '같은 시각 A'),
        row(12, '2027-01-20T19:30:00+09:00', '같은 시각 B'),
        row(13, '2027-01-20T21:00:00+09:00', '혼자 있는 회차'),
      ],
      nextCursor: null,
      hasNext: false,
    })
    renderPage('/lastcall?view=calendar&date=2027-01-20')

    const selected = await screen.findByRole('region', { name: /1월 20일 \(/ })
    // 카드 수와 무관하게 구간마다 캐러셀 하나다 — 한 장인 21:00도 같은 폭으로 선다.
    expect(within(selected).getAllByRole('list').map((list) => list.getAttribute('aria-label')))
      .toEqual(['19:30 시작 공연 2개', '21:00 시작 공연 1개'])
  })

  it('달을 넘기면 그 달의 달력을 다시 조회하고 목록은 1일로 옮긴다', async () => {
    const calendar = vi.spyOn(lastcall, 'loadLastcallCalendar').mockResolvedValue([])
    const list = vi.spyOn(lastcall, 'loadLastcall').mockResolvedValue(emptyPage)
    const user = userEvent.setup()
    renderPage('/lastcall?view=calendar&date=2027-01-15')

    await waitFor(() => expect(calendar).toHaveBeenCalledTimes(1))
    await user.click(screen.getByRole('button', { name: '다음 달' }))
    expect(await screen.findByText('2027년 2월')).toBeInTheDocument()
    await waitFor(() => expect(calendar).toHaveBeenCalledTimes(2))
    expect(calendar.mock.calls.map(([only]) => only)).toEqual([
      { from: '2027-01-01', to: '2027-01-31' },
      { from: '2027-02-01', to: '2027-02-28' },
    ])
    await waitFor(() => expect(list).toHaveBeenCalledTimes(2))
    expect(list.mock.calls.map(([only]) => only.from)).toEqual(['2027-01-15', '2027-02-01'])
  })

  it('두 보기가 실제로 다른 것을 그린다 — 목록 보기는 달력도 월 이동도 없다', async () => {
    vi.spyOn(lastcall, 'loadLastcallCalendar').mockResolvedValue([
      { date: '2026-10-07', performanceCount: 2 },
    ])
    vi.spyOn(lastcall, 'loadLastcall').mockResolvedValue(emptyPage)
    const user = userEvent.setup()
    renderPage('/lastcall?view=calendar&date=2026-10-07')

    // 달력 보기: 격자와 월 이동이 있다.
    expect(await screen.findByRole('button', { name: '10월 7일, 임박 공연 2개' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '다음 달' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '목록 보기' }))

    // 목록 보기: 둘 다 없다. 예전에는 `view`를 보지 않아 두 보기가 같은 화면이었고, 토글이
    // 눌리기는 하는데 아무것도 바뀌지 않는 죽은 버튼 두 개였다.
    expect(screen.queryByRole('button', { name: '10월 7일, 임박 공연 2개' })).not.toBeInTheDocument()
    // 오늘부터 7일은 달과 무관하다. 화살표를 남기면 눌러도 목록이 그대로인 죽은 컨트롤이 된다.
    expect(screen.queryByRole('button', { name: '다음 달' })).not.toBeInTheDocument()
  })

  it('목록 보기는 오늘부터 7일을 조회한다 — 고른 날짜를 보지 않는다', async () => {
    vi.spyOn(lastcall, 'loadLastcallCalendar').mockResolvedValue([])
    const list = vi.spyOn(lastcall, 'loadLastcall').mockResolvedValue(emptyPage)
    // 진입 시 `date`가 한참 뒤인데도 전체보기의 범위는 오늘부터다 — 이 보기는 날짜를
    // 고르는 화면이 아니라 "지금부터 가까운 것"을 훑는 화면이다.
    renderPage('/lastcall?view=list&date=2027-12-25')

    await waitFor(() => expect(list).toHaveBeenCalled())
    expect(list.mock.calls[0]![0]).toMatchObject({ from: kstToday(), to: kstDay(6) })
  })

  it('목록 보기는 날짜로 묶고 처음 이틀은 오늘·내일로 적는다', async () => {
    vi.spyOn(lastcall, 'loadLastcallCalendar').mockResolvedValue([])
    vi.spyOn(lastcall, 'loadLastcall').mockResolvedValue({
      items: [
        row(1, `${kstToday()}T14:00:00+09:00`, '오늘 공연'),
        row(2, `${kstDay(1)}T19:00:00+09:00`, '내일 공연'),
        row(3, `${kstDay(4)}T19:00:00+09:00`, '나흘 뒤 공연'),
      ],
      nextCursor: null,
      hasNext: false,
    })
    renderPage('/lastcall?view=list')

    expect(await screen.findByRole('heading', { name: '오늘' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '내일' })).toBeInTheDocument()
    // 이틀을 넘기면 이름이 아니라 날짜다.
    const fourth = kstDay(4)
    const weekday = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', weekday: 'short' })
      .format(new Date(`${fourth}T00:00:00+09:00`))
    expect(screen.getByRole('heading', {
      name: `${Number(fourth.slice(5, 7))}월 ${Number(fourth.slice(8, 10))}일 (${weekday})`,
    })).toBeInTheDocument()
    expect(screen.getByText('오늘 공연')).toBeInTheDocument()
    expect(screen.getByText('나흘 뒤 공연')).toBeInTheDocument()
  })

  it('보기를 바꿔도 고른 날짜를 유지한다', async () => {
    vi.spyOn(lastcall, 'loadLastcallCalendar').mockResolvedValue([])
    vi.spyOn(lastcall, 'loadLastcall').mockResolvedValue(emptyPage)
    const user = userEvent.setup()
    renderPage('/lastcall?view=calendar&date=2027-02-01')

    expect(await screen.findByText('2027년 2월')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '목록 보기' }))
    expect(screen.getByTestId('location')).toHaveTextContent('date=2027-02-01')
    // 되돌아오면 달력이 그 달 그대로다 — 전체보기를 거쳤다고 고른 날짜를 잃지 않는다.
    await user.click(screen.getByRole('button', { name: '달력 보기' }))
    expect(screen.getByText('2027년 2월')).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('date=2027-02-01')
  })

  it('머리글 숫자는 달력 값이라 받은 행 수와 무관하게 하루 총 회차를 말한다', async () => {
    vi.spyOn(lastcall, 'loadLastcallCalendar').mockResolvedValue([{ date: '2026-10-07', performanceCount: 124 }])
    vi.spyOn(lastcall, 'loadLastcall').mockResolvedValue({
      items: [row(1, '2026-10-07T14:00:00+09:00', '첫 회차')], nextCursor: null, hasNext: false,
    })
    renderPage('/lastcall?view=calendar&date=2026-10-07')

    const selected = await screen.findByRole('region', { name: /10월 7일 \(/ })
    // 카드는 한 장이지만 머리글은 하루 전체를 말한다. 달력 칸과 같은 숫자여야
    // 한다(`PERF-LAST-007`) — 받은 행으로 세면 한 화면에 두 숫자가 다르게 선다.
    expect(within(selected).getByText('공연 124개')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '10월 7일, 임박 공연 124개' })).toBeInTheDocument()
  })

  it('커서가 끝없이 와도 상한에서 멈춘다', async () => {
    vi.spyOn(lastcall, 'loadLastcallCalendar').mockResolvedValue([])
    // 서버가 계약을 어기고 커서를 계속 돌려주는 경우다. 재귀가 안 멈추면 탭이 굳는다 —
    // `더보기` 시절에는 사용자가 안 누르는 것이 브레이크였고, 지금은 이 상한이 그 역할이다.
    const list = vi.spyOn(lastcall, 'loadLastcall').mockImplementation(async () => ({
      items: [row(1, '2026-10-07T14:00:00+09:00', '첫 회차')], nextCursor: 'c1', hasNext: true,
    }))
    renderPage('/lastcall?date=2026-10-07')

    await waitFor(() => expect(list).toHaveBeenCalledTimes(20))
    // 멈춘 뒤에는 헛도는 로딩 줄도 남기지 않는다.
    await waitFor(() => expect(screen.queryByText('남은 공연을 불러오는 중이에요.')).not.toBeInTheDocument())
    expect(list).toHaveBeenCalledTimes(20)
  })

  it('한 달이 실패해도 다음 달 조회가 성공하면 오류 화면이 걷힌다', async () => {
    vi.spyOn(lastcall, 'loadLastcallCalendar')
      .mockRejectedValueOnce(new Error('조회 실패'))
      .mockResolvedValue([])
    vi.spyOn(lastcall, 'loadLastcall').mockResolvedValue(emptyPage)
    const user = userEvent.setup()
    renderPage('/lastcall?view=calendar&date=2027-02-01')

    expect(await screen.findByText('임박 공연을 불러오지 못했어요.')).toBeInTheDocument()
    // 월 이동 버튼은 오류 화면 위에 그대로 보인다. 그걸 눌러 성공한 조회가 오류를 걷지
    // 않으면 사용자는 `다시 시도` 말고는 화면을 되살릴 방법이 없다.
    await user.click(screen.getByRole('button', { name: '다음 달' }))
    expect(await screen.findByText('2027년 3월')).toBeInTheDocument()
    expect(await screen.findByText('이 날짜에는 임박 공연이 없어요')).toBeInTheDocument()
    expect(screen.queryByText('임박 공연을 불러오지 못했어요.')).not.toBeInTheDocument()
  })

  it('이어받기 응답이 늦게 와도 그 사이 바꾼 날짜의 목록을 덮지 않는다', async () => {
    vi.spyOn(lastcall, 'loadLastcallCalendar').mockResolvedValue([
      { date: '2026-10-07', performanceCount: 2 },
      { date: '2026-10-08', performanceCount: 1 },
    ])
    let arriveLate: (page: lastcall.LastcallPage) => void = () => {}
    vi.spyOn(lastcall, 'loadLastcall').mockImplementation(async (params) => {
      if (params.cursor) return new Promise<lastcall.LastcallPage>((resolve) => { arriveLate = resolve })
      if (params.from === '2026-10-08') {
        return { items: [row(9, '2026-10-08T14:00:00+09:00', '다음 날 회차')], nextCursor: null, hasNext: false }
      }
      return { items: [row(1, '2026-10-07T14:00:00+09:00', '첫 회차')], nextCursor: 'c1', hasNext: true }
    })
    const user = userEvent.setup()
    renderPage('/lastcall?view=calendar&date=2026-10-07')

    // 1페이지가 서면 2페이지 요청은 효과가 스스로 띄운다. 그 응답이 매달린 채로 날짜를 옮긴다.
    expect(await screen.findByText('첫 회차')).toBeInTheDocument()
    await waitFor(() => expect(vi.mocked(lastcall.loadLastcall).mock.calls.some(([only]) => only.cursor === 'c1')).toBe(true))
    await user.click(screen.getByRole('button', { name: /10월 8일/ }))
    expect(await screen.findByText('다음 날 회차')).toBeInTheDocument()

    // 뒤늦게 도착한 7일의 2페이지가 지금 목록을 덮으면 `fresh`가 거짓이 되고, 재조회를 걸
    // 효과는 이미 다 돌았으므로 화면이 로딩 상태로 굳는다.
    await act(async () => {
      arriveLate({ items: [row(2, '2026-10-07T19:00:00+09:00', '늦게 온 회차')], nextCursor: null, hasNext: false })
    })
    expect(screen.getByText('다음 날 회차')).toBeInTheDocument()
    expect(screen.queryByText('늦게 온 회차')).not.toBeInTheDocument()
    expect(screen.queryByText('임박 공연을 불러오는 중이에요.')).not.toBeInTheDocument()
  })

  it('이어받기가 실패하면 멈추고, 이미 받은 페이지는 남는다', async () => {
    vi.spyOn(lastcall, 'loadLastcallCalendar').mockResolvedValue([])
    const list = vi.spyOn(lastcall, 'loadLastcall')
      .mockResolvedValueOnce({ items: [row(1, '2026-10-07T14:00:00+09:00', '첫 회차')], nextCursor: 'c1', hasNext: true })
      .mockRejectedValueOnce(new Error('조회 실패'))
    const user = userEvent.setup()
    renderPage('/lastcall?date=2026-10-07')

    expect(await screen.findByText('다음 페이지를 불러오지 못했어요.')).toBeInTheDocument()
    // 2페이지 실패가 1페이지를 버릴 이유는 아니다 — 페이지 전체가 오류 화면이 되지 않는다.
    expect(screen.getByText('첫 회차')).toBeInTheDocument()
    expect(screen.queryByText('임박 공연을 불러오지 못했어요.')).not.toBeInTheDocument()
    // 실패한 채로 효과가 스스로 다시 부르면 같은 요청을 무한히 재시도한다. 두 번에서 멈춰야 한다.
    await waitFor(() => expect(list).toHaveBeenCalledTimes(2))
    expect(list).toHaveBeenCalledTimes(2)

    // 같은 날짜에서 다시 시도해 성공하면 오류가 걷히고 페이지가 붙는다. `setMoreFailure`는
    // 자기 날짜의 실패만 지우도록 키로 가드돼 있으므로, 그 가드가 틀리면 오류가 남는다.
    vi.mocked(lastcall.loadLastcall)
      .mockResolvedValueOnce({ items: [row(2, '2026-10-07T19:00:00+09:00', '이어 받은 회차')], nextCursor: null, hasNext: false })
    await user.click(screen.getByRole('button', { name: '다시 시도' }))
    expect(await screen.findByText('이어 받은 회차')).toBeInTheDocument()
    expect(screen.queryByText('다음 페이지를 불러오지 못했어요.')).not.toBeInTheDocument()
  })

  it('오류를 보여주고 같은 달을 다시 조회한다', async () => {
    const calendar = vi.spyOn(lastcall, 'loadLastcallCalendar')
      .mockRejectedValueOnce(new Error('조회 실패'))
      .mockResolvedValueOnce([])
    vi.spyOn(lastcall, 'loadLastcall').mockResolvedValue(emptyPage)
    const user = userEvent.setup()
    renderPage('/lastcall?view=calendar&date=2027-02-01')

    expect(await screen.findByText('임박 공연을 불러오지 못했어요.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '다시 시도' }))
    expect(await screen.findByText('이 날짜에는 임박 공연이 없어요')).toBeInTheDocument()
    expect(calendar.mock.calls.map(([only]) => only.from)).toEqual(['2027-02-01', '2027-02-01'])
  })

  /**
   * 날짜 없이 들어오면 공연이 있는 가장 가까운 날로 연다(2026-09-25 배포본 실측 재현 —
   * 오늘 0개, 26일 24개, 27일 16개). 기대값이 날짜에 달려 있어 여기서만 `Date`를 고정한다.
   * 타이머는 가짜로 바꾸지 않으므로 testing-library의 비동기 대기와 얽히지 않는다.
   */
  describe('날짜 없이 들어올 때', () => {
    const september = [
      { date: '2026-09-24', performanceCount: 9 },
      { date: '2026-09-26', performanceCount: 24 },
      { date: '2026-09-27', performanceCount: 16 },
    ]

    afterEach(() => vi.useRealTimers())

    function atNoonOfSeptember25() {
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(new Date('2026-09-25T03:00:00Z'))
    }

    it('오늘이 비었으면 공연이 있는 가장 가까운 날을 고르고 주소에 남긴다', async () => {
      atNoonOfSeptember25()
      vi.spyOn(lastcall, 'loadLastcallCalendar').mockResolvedValue(september)
      const list = vi.spyOn(lastcall, 'loadLastcall').mockImplementation(async (q) => (q.from === '2026-09-26'
        ? { items: [row(1, '2026-09-26T10:00:00Z', '연극 A')], nextCursor: null, hasNext: false }
        : emptyPage))
      renderPage('/lastcall')

      expect(await screen.findByText('연극 A')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: '9월 26일, 임박 공연 24개' })).toHaveAttribute('aria-pressed', 'true')
      // 지난 날(24일)은 공연이 있어도 고르지 않는다.
      expect(screen.getByRole('button', { name: '9월 24일, 임박 공연 9개' })).toHaveAttribute('aria-pressed', 'false')
      await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('date=2026-09-26'))
      expect(screen.queryByText('이 날짜에는 임박 공연이 없어요')).not.toBeInTheDocument()
      expect(list.mock.calls.some(([only]) => only.from === '2026-09-26')).toBe(true)
    })

    it('달력이 오기 전에는 오늘의 빈 상태를 먼저 그리지 않는다', async () => {
      atNoonOfSeptember25()
      let answer: (days: lastcall.LastcallDay[]) => void = () => {}
      vi.spyOn(lastcall, 'loadLastcallCalendar').mockReturnValue(new Promise((resolve) => { answer = resolve }))
      vi.spyOn(lastcall, 'loadLastcall').mockResolvedValue(emptyPage)
      renderPage('/lastcall')

      expect(await screen.findByText('임박 공연을 불러오는 중이에요.')).toBeInTheDocument()
      expect(screen.queryByText('이 날짜에는 임박 공연이 없어요')).not.toBeInTheDocument()
      await act(async () => answer(september))
      await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('date=2026-09-26'))
    })

    it('날짜를 준 링크는 비어 있어도 그 날을 연다', async () => {
      atNoonOfSeptember25()
      vi.spyOn(lastcall, 'loadLastcallCalendar').mockResolvedValue(september)
      vi.spyOn(lastcall, 'loadLastcall').mockResolvedValue(emptyPage)
      renderPage('/lastcall?view=calendar&date=2026-09-25')

      expect(await screen.findByText('이 날짜에는 임박 공연이 없어요')).toBeInTheDocument()
      expect(await screen.findByRole('button', { name: '9월 25일, 오늘' })).toHaveAttribute('aria-pressed', 'true')
      expect(screen.getByTestId('location')).toHaveTextContent('date=2026-09-25')
    })

    it('이번 달 남은 날에 공연이 없으면 오늘의 빈 상태에 머문다', async () => {
      atNoonOfSeptember25()
      vi.spyOn(lastcall, 'loadLastcallCalendar').mockResolvedValue([{ date: '2026-09-24', performanceCount: 9 }])
      vi.spyOn(lastcall, 'loadLastcall').mockResolvedValue(emptyPage)
      renderPage('/lastcall')

      expect(await screen.findByText('이 날짜에는 임박 공연이 없어요')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: '9월 25일, 오늘' })).toHaveAttribute('aria-pressed', 'true')
      expect(screen.getByTestId('location')).not.toHaveTextContent('date=')
    })

    it('오늘에 공연이 있으면 오늘을 연다', async () => {
      atNoonOfSeptember25()
      vi.spyOn(lastcall, 'loadLastcallCalendar').mockResolvedValue([...september, { date: '2026-09-25', performanceCount: 3 }])
      vi.spyOn(lastcall, 'loadLastcall').mockResolvedValue(emptyPage)
      renderPage('/lastcall')

      expect(await screen.findByRole('button', { name: '9월 25일, 오늘, 임박 공연 3개' })).toHaveAttribute('aria-pressed', 'true')
    })
  })

  it('보기 토글은 44px이고 제목과 겹치는 안내문을 두지 않는다', async () => {
    vi.spyOn(lastcall, 'loadLastcallCalendar').mockResolvedValue([])
    vi.spyOn(lastcall, 'loadLastcall').mockResolvedValue(emptyPage)
    renderPage('/lastcall?view=calendar&date=2027-02-01')

    for (const name of ['달력 보기', '목록 보기']) expect(screen.getByRole('button', { name })).toHaveClass('min-h-11')
    // `마감 임박`은 화면에 쓰지 않는 이름이다(frontend/CLAUDE.md 기능 이름 표).
    expect(screen.queryByText(/마감 임박/)).not.toBeInTheDocument()
    await screen.findByText('이 날짜에는 임박 공연이 없어요')
  })
})
