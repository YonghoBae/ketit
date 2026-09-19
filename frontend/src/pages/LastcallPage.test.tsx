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
  it('keeps the home preview focused on the list without view or month controls', () => {
    render(<StoreProvider><MemoryRouter initialEntries={['/']}><App /></MemoryRouter></StoreProvider>)
    const lastcall = screen.getByRole('region', { name: '라스트콜' })
    expect(within(lastcall).queryByRole('group', { name: '보기 방식' })).not.toBeInTheDocument()
    expect(within(lastcall).queryByLabelText('조회 월')).not.toBeInTheDocument()
    expect(within(lastcall).getByRole('link', { name: '전체 보기' })).toHaveAttribute('href', '/lastcall?view=list')
  })

  it('restores the calendar date on direct entry and browser back from a ticket', async () => {
    function Back() { const navigate = useNavigate(); return <button onClick={() => navigate(-1)}>검증 뒤로</button> }
    const user = userEvent.setup()
    render(<StoreProvider><MemoryRouter initialEntries={['/lastcall?view=calendar&date=2026-09-09']}><Back /><App /></MemoryRouter></StoreProvider>)
    const selected = screen.getByRole('region', { name: '9월 9일 라스트콜' })
    expect(within(selected).getAllByRole('link', { name: '티켓 보기' })).toHaveLength(2)
    await user.click(within(selected).getAllByRole('link', { name: '티켓 보기' })[0])
    await user.click(screen.getByRole('button', { name: '검증 뒤로' }))
    expect(screen.getByRole('button', { name: '달력 보기' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('region', { name: '9월 9일 라스트콜' })).toBeInTheDocument()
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
    expect(within(day).getByText('20:00')).toBeInTheDocument()
    expect(within(day).getByText('DAY6 2026 WORLD TOUR')).toBeInTheDocument()
    await user.click(day)
    const selected = screen.getByRole('region', { name: '9월 5일 라스트콜' })
    expect(within(selected).getByText('DAY6 2026 WORLD TOUR')).toBeInTheDocument()
    expect(within(selected).queryByText('뮤지컬 웃는 남자')).not.toBeInTheDocument()
  })

  it('summarizes multiple listings on September 9', async () => {
    const user = userEvent.setup()
    renderPage()
    await user.click(screen.getByRole('button', { name: '달력 보기' }))
    const day = screen.getByRole('button', { name: /9월 9일, 라스트콜 2건, 19:30 뮤지컬 데스노트, 20:00 DAY6 2026 ENCORE/ })
    expect(within(day).getByText('뮤지컬 데스노트')).toBeInTheDocument()
    expect(within(day).getByText('DAY6 2026 ENCORE')).toBeInTheDocument()
    expect(within(day).queryByText('+1건')).not.toBeInTheDocument()
    await user.click(day)
    expect(within(screen.getByRole('region', { name: '9월 9일 라스트콜' })).getAllByRole('link', { name: '티켓 보기' })).toHaveLength(2)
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
    expect(today).toHaveClass('border-brand-green', 'bg-brand-green-soft', 'text-ink')
  })
})
