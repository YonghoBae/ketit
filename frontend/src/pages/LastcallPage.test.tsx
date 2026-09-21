import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useNavigate } from 'react-router'
import { describe, expect, it } from 'vitest'
import App from '../App'
import { StoreProvider } from '../data/store'

function renderPage() {
  return render(<StoreProvider><MemoryRouter initialEntries={['/lastcall']}><App /></MemoryRouter></StoreProvider>)
}

describe('LastcallPage', () => {
  it('keeps the dated lastcall list on the standalone page', () => {
    render(<StoreProvider><MemoryRouter initialEntries={['/']}><App /></MemoryRouter></StoreProvider>)
    expect(screen.queryByRole('region', { name: '라스트콜' })).not.toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: '라스트콜 달력' })[0]).toHaveAttribute('href', '/lastcall?view=calendar')
  })

  it('restores the calendar date on direct entry and browser back from a ticket', async () => {
    function Back() { const navigate = useNavigate(); return <button onClick={() => navigate(-1)}>검증 뒤로</button> }
    const user = userEvent.setup()
    render(<StoreProvider><MemoryRouter initialEntries={['/lastcall?view=calendar&date=2026-09-09']}><Back /><App /></MemoryRouter></StoreProvider>)
    const selected = screen.getByRole('region', { name: /9월 9일 라스트콜/ })
    // 회차로 접혀 카드가 둘이다 — 매물 하나뿐인 회차는 `티켓 보기`, 여럿인 회차는 `매물 보기`.
    expect(within(selected).getAllByRole('link', { name: '티켓 보기' })).toHaveLength(1)
    await user.click(within(selected).getAllByRole('link', { name: '티켓 보기' })[0])
    await user.click(screen.getByRole('button', { name: '검증 뒤로' }))
    expect(screen.getByRole('button', { name: '달력 보기' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('region', { name: /9월 9일 라스트콜/ })).toBeInTheDocument()
  })

  it('falls back safely for an impossible date query', () => {
    render(<StoreProvider><MemoryRouter initialEntries={['/lastcall?view=calendar&date=2026-02-31']}><App /></MemoryRouter></StoreProvider>)
    expect(screen.getByText('2026년 9월')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: '2월 31일 라스트콜' })).not.toBeInTheDocument()
  })
  it('opens the standalone list page directly', () => {
    renderPage()
    expect(screen.getByRole('heading', { name: '공연일로 찾는 라스트콜' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '리스트 보기' })).toHaveAttribute('aria-pressed', 'true')
    const lastcall = screen.getByRole('region', { name: '공연일로 찾는 라스트콜' })
    expect(within(lastcall).getByText('뮤지컬 웃는 남자')).toBeInTheDocument()
    expect(within(lastcall).getByText('DAY6 2026 WORLD TOUR')).toBeInTheDocument()
    expect(document.title).toBe('공연일로 찾는 라스트콜 · KETIT')
  })

  it('switches to the calendar and filters cards by the selected date', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(screen.getByRole('button', { name: '달력 보기' }))
    expect(screen.getByRole('button', { name: '달력 보기' })).toHaveAttribute('aria-pressed', 'true')
    const day = screen.getByRole('button', { name: /9월 5일, 라스트콜 1건, 20:00 DAY6 2026 WORLD TOUR/ })
    // 칸에는 건수만 싣는다. 시간·제목을 9~11px로 욱여넣던 것을 걷어냈고, 그 내용은
    // 여전히 aria-label로 읽히므로 위 질의가 그대로 성립한다.
    expect(within(day).getByText('1건')).toBeInTheDocument()
    expect(within(day).queryByText('DAY6 2026 WORLD TOUR')).not.toBeInTheDocument()
    await user.click(day)
    const selected = screen.getByRole('region', { name: /9월 5일 라스트콜/ })
    expect(within(selected).getByText('DAY6 2026 WORLD TOUR')).toBeInTheDocument()
    expect(within(selected).queryByText('뮤지컬 웃는 남자')).not.toBeInTheDocument()
  })

  it('summarizes multiple listings on September 9', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(screen.getByRole('button', { name: '달력 보기' }))
    // 9일은 매물 3건이지만 공연·회차로는 둘이다 — DAY6 20:00에 매물이 둘 걸려 있다.
    const day = screen.getByRole('button', { name: /9월 9일, 라스트콜 3건, 19:30 뮤지컬 데스노트, 20:00 DAY6 2026 ENCORE/ })
    expect(within(day).getByText('3건')).toBeInTheDocument()
    await user.click(day)
    const selected = screen.getByRole('region', { name: /9월 9일 라스트콜/ })
    // 매물이 하나뿐인 회차는 그 티켓으로, 여럿인 회차는 공연 상세로 보낸다.
    expect(within(selected).getAllByRole('link', { name: '티켓 보기' })).toHaveLength(1)
    expect(within(selected).getAllByRole('link', { name: '매물 보기' })).toHaveLength(1)
    expect(within(selected).getByText('매물 2건')).toBeInTheDocument()
    // 20:00은 매물 2건이지만 카드는 한 장이라 캐러셀로 감싸지 않는다. 매물 수로 갈랐을 때
    // 이 한 장만 폭이 깎여, 같은 화면의 19:30 카드와 버튼 길이가 달랐다.
    expect(within(selected).queryByRole('list', { name: /20:00 시작/ })).not.toBeInTheDocument()
  })

  it('같은 시각 구간을 하나로 묶고 시간순으로 세운다', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(screen.getByRole('button', { name: '달력 보기' }))
    await user.click(screen.getByRole('button', { name: /9월 9일, 라스트콜 3건/ }))

    const selected = screen.getByRole('region', { name: /9월 9일 라스트콜/ })
    // 시각은 구간 머리글에 한 번만 적힌다. 카드마다 반복하면 같은 값이 여러 번 찍힌다.
    const groups = within(selected).getAllByRole('region')
    expect(groups.map((group) => group.getAttribute('aria-label'))).toEqual(['19:30 시작', '20:00 시작'])
  })

  it('moves between months and offers a search exit for an empty month', () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: '다음 달' }))
    expect(screen.getByText('2026년 10월')).toBeInTheDocument()
    expect(screen.getByText('이달에는 라스트콜 티켓이 없어요')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '다음 달' }))
    expect(screen.getByText('2026년 11월')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '다음 달' }))
    expect(screen.getByText('2026년 12월')).toBeInTheDocument()
    expect(within(screen.getByRole('main')).getByRole('link', { name: '티켓 검색' })).toHaveAttribute('href', '/search')
  })

  it('shares the selected month between calendar and list views', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(screen.getByRole('button', { name: '달력 보기' }))
    await user.click(screen.getByRole('button', { name: '다음 달' }))
    expect(screen.getByText('2026년 10월')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '리스트 보기' }))
    expect(screen.getByText('2026년 10월')).toBeInTheDocument()
    expect(screen.getByText('이달에는 라스트콜 티켓이 없어요')).toBeInTheDocument()
  })

  it('uses brand mint for selection and exposes today independently', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(screen.getByRole('button', { name: '달력 보기' }))
    const today = screen.getByRole('button', { current: 'date' })
    expect(today).toHaveAttribute('aria-pressed', 'true')
    expect(today).toHaveClass('border-brand-green', 'bg-brand-green-soft')
  })
})
