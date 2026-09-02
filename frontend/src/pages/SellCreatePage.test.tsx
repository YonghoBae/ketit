import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import App from '../App'
import { StoreProvider, useStore } from '../data/store'

/** 등록 결과를 store에서 직접 읽는다 — `/my/sales`는 다른 웨이브 소관이다. */
function Probe() {
  const { sellerListings, reverseListings } = useStore()
  return (
    <output data-testid="probe">
      {sellerListings.length}/{reverseListings.length}/{sellerListings[0].status}/
      {sellerListings[0].kind}
    </output>
  )
}

function renderSell() {
  return render(
    <StoreProvider>
      <MemoryRouter initialEntries={['/sell']}>
        <App />
      </MemoryRouter>
      <Probe />
    </StoreProvider>,
  )
}

const probe = () => screen.getByTestId('probe').textContent
const submit = () => screen.getByRole('button', { name: '티켓 등록 완료하기' })

describe('SellCreatePage', () => {
  it('renders the form with the KOPIS face value and no shipping-fee input', () => {
    renderSell()
    expect(screen.getByRole('heading', { level: 1, name: '판매 등록' })).toBeInTheDocument()
    expect(screen.getByText('VIP석 1매 정가 (구입가격 상한)')).toBeInTheDocument()
    expect(screen.getAllByText('190,000원').length).toBeGreaterThan(0)
    // ESCROW-AMT-002 — 배송비는 플랫폼 상수다. 판매자가 입력할 수 있으면 안 된다.
    expect(screen.queryByLabelText(/배송비/)).not.toBeInTheDocument()
    expect(screen.queryByRole('spinbutton', { name: /배송/ })).not.toBeInTheDocument()
  })

  it('adds exactly one AVAILABLE listing for a valid normal sale', async () => {
    const user = userEvent.setup()
    renderSell()
    expect(probe()).toBe('3/3/AVAILABLE/DUTCH')
    await user.click(submit())
    expect(probe()).toBe('4/3/AVAILABLE/NORMAL')
  })

  it('rejects a price above the face value and adds nothing', async () => {
    const user = userEvent.setup()
    renderSell()
    const price = screen.getByLabelText(/1매당 판매 단가/)
    await user.clear(price)
    await user.type(price, '200000')
    await user.click(submit())
    expect(screen.getByRole('alert')).toHaveTextContent(
      '판매가는 정가 190,000원 이하로만 등록할 수 있어요.',
    )
    expect(probe()).toBe('3/3/AVAILABLE/DUTCH')
  })

  it('rejects a dutch floor price above its start price', async () => {
    const user = userEvent.setup()
    renderSell()
    await user.click(screen.getByRole('radio', { name: /역경매 \(더치옥션\)/ }))
    const floor = screen.getByLabelText(/최저 단가 \(하한가\)/)
    await user.clear(floor)
    await user.type(floor, '185000')
    const start = screen.getByLabelText(/시작 단가 \(상한\)/)
    await user.clear(start)
    await user.type(start, '180000')
    await user.click(submit())
    expect(screen.getByRole('alert')).toHaveTextContent('최저가는 시작가보다 높을 수 없어요.')
    expect(probe()).toBe('3/3/AVAILABLE/DUTCH')
  })

  it('rejects a dutch start price above the face value', async () => {
    const user = userEvent.setup()
    renderSell()
    await user.click(screen.getByRole('radio', { name: /역경매 \(더치옥션\)/ }))
    const start = screen.getByLabelText(/시작 단가 \(상한\)/)
    await user.clear(start)
    await user.type(start, '195000')
    await user.click(submit())
    expect(screen.getByRole('alert')).toHaveTextContent(
      '시작가는 정가 190,000원 이하로만 등록할 수 있어요.',
    )
    expect(probe()).toBe('3/3/AVAILABLE/DUTCH')
  })

  it('creates a linked reverse listing for a valid dutch sale', async () => {
    const user = userEvent.setup()
    renderSell()
    await user.click(screen.getByRole('radio', { name: /역경매 \(더치옥션\)/ }))
    expect(screen.getByText('190,000원 ➔ 최저 140,000원 (총 12회 인하)')).toBeInTheDocument()
    await user.click(submit())
    expect(probe()).toBe('4/4/AVAILABLE/DUTCH')
  })

  it('requires at least one transfer method', async () => {
    const user = userEvent.setup()
    renderSell()
    await user.click(screen.getByRole('checkbox', { name: /PIN \/ 모바일 전달/ }))
    await user.click(screen.getByRole('checkbox', { name: /현장 수령/ }))
    await user.click(submit())
    expect(screen.getByRole('alert')).toHaveTextContent(
      '양도 / 배송 방식을 1개 이상 선택해주세요.',
    )
    expect(probe()).toBe('3/3/AVAILABLE/DUTCH')
  })
})

// 결함 11 — 원본이 `*`로 표시하던 필수 항목 7개. 색만이 아니라 이름으로도 읽힌다.
describe('SellCreatePage 필수 표시', () => {
  it('marks all seven required labels and announces them to assistive tech', () => {
    render(
      <StoreProvider>
        <MemoryRouter initialEntries={['/sell']}>
          <App />
        </MemoryRouter>
      </StoreProvider>,
    )
    const required = [
      '공연 회차 일시',
      '판매 수량',
      '좌석 형태',
      '좌석 등급',
      '1매당 판매 단가',
      '양도 / 배송 방식 (1개 이상 선택)',
    ]
    // `*`는 aria-hidden, 뜻은 sr-only `(필수)`가 옮긴다 — 장식으로만 두지 않는다.
    const markers = screen.getAllByText('*', { selector: '[aria-hidden="true"]' })
    expect(markers).toHaveLength(required.length)
    for (const [i, marker] of markers.entries()) {
      const owner = marker.closest('label, legend')!
      expect(owner.textContent?.replace(/\s+/g, ' ')).toContain(required[i])
      expect(marker.nextElementSibling).toHaveTextContent('(필수)')
    }
  })
})
