import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import App from '../App'
import { StoreProvider } from '../data/store'

function renderAt(path: string) {
  return render(
    <StoreProvider>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </StoreProvider>,
  )
}

describe('TicketDetailPage', () => {
  it('shows performance, seat and casting information', () => {
    renderAt('/tickets/jekyll')
    expect(screen.getByText('뮤지컬 지킬앤하이드')).toBeInTheDocument()
    expect(screen.getByText('샤롯데씨어터')).toBeInTheDocument()
    // 원본 `.seat-card`는 좌석등급 / 구역 · 열 / 매수 3칸이다.
    expect(screen.getByText('좌석등급').nextElementSibling).toHaveTextContent('R석')
    expect(screen.getByText('구역 · 열').nextElementSibling).toHaveTextContent('2층 3열')
    expect(screen.getByText('매수').nextElementSibling).toHaveTextContent('2매 연석')
    expect(
      screen.getByText('지킬/하이드 홍광호 · 루시 선민 · 엠마 윤공주'),
    ).toBeInTheDocument()
  })

  it('lists 러닝타임 and 관람등급 in the performance info block', () => {
    renderAt('/tickets/jekyll')
    expect(screen.getByText('러닝타임')).toBeInTheDocument()
    expect(screen.getByText('160분 (인터미션 20분)')).toBeInTheDocument()
    expect(screen.getByText('관람등급')).toBeInTheDocument()
    expect(screen.getByText('만 8세 이상')).toBeInTheDocument()
  })

  it('shows the price in the summary block, above 회차 선택', () => {
    renderAt('/tickets/jekyll')
    expect(screen.getByText('정가 160,000원')).toBeInTheDocument()
    expect(screen.getByText('-7.5%')).toBeInTheDocument()
    // 무엇을 사는지가 언제 볼지보다 먼저 온다.
    const title = screen.getByRole('heading', { level: 2, name: '뮤지컬 지킬앤하이드' })
    const picker = screen.getByText('회차 선택')
    expect(title.compareDocumentPosition(picker)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })

  it('breaks down the price with a zero platform fee', () => {
    renderAt('/tickets/jekyll')
    expect(screen.getByText('정가 (KOPIS 연동)')).toBeInTheDocument()
    expect(screen.getByText('티켓 금액')).toBeInTheDocument()
    expect(screen.queryByText('판매단가')).not.toBeInTheDocument()
    expect(screen.getByText('160,000원')).toBeInTheDocument()
    // 판매가는 상단 요약 블록에도 나오므로 명세 행으로 좁힌다.
    expect(screen.getByText('결제 금액').nextElementSibling).toHaveTextContent('148,000원')
    expect(screen.getByText('0원 (수수료 무료)')).toBeInTheDocument()
    expect(screen.getByText('0원 (모바일 · 공식양도)')).toBeInTheDocument()
  })

  it('charges 3,000원 배송비 on a 실물배송 ticket and adds it to the total', () => {
    renderAt('/tickets/laughs')
    expect(screen.getByText('3,000원 (지류 · 실물배송)')).toBeInTheDocument()
    expect(screen.getByText('결제 금액').nextElementSibling).toHaveTextContent('181,000원')
  })

  it('redirects an unknown ticket id to the market home', () => {
    renderAt('/tickets/nope')
    expect(screen.getByRole('heading', { level: 1, name: '마켓' })).toBeInTheDocument()
  })

  it('sends the CTA to checkout without creating an order', async () => {
    const user = userEvent.setup()
    renderAt('/tickets/day6')
    await user.click(screen.getByRole('button', { name: '안전결제로 구매하기' }))
    // 확인 단계일 뿐 — 아직 주문은 없다.
    expect(screen.getByRole('heading', { level: 1, name: '안전결제' })).toBeInTheDocument()
    expect(screen.queryByText('안전결제가 완료됐어요')).not.toBeInTheDocument()
    expect(screen.getByText('DAY6 2026 WORLD TOUR')).toBeInTheDocument()
  })

  it('creates the PAID order only when checkout is approved', async () => {
    const user = userEvent.setup()
    renderAt('/tickets/day6')
    await user.click(screen.getByRole('button', { name: '안전결제로 구매하기' }))
    await user.click(screen.getByRole('button', { name: '121,000원 안전결제 승인하기' }))
    expect(screen.getByRole('heading', { level: 1, name: '거래 진행' })).toBeInTheDocument()
    expect(screen.getByText('안전결제가 완료됐어요')).toBeInTheDocument()
    expect(screen.getByText('DAY6 2026 WORLD TOUR')).toBeInTheDocument()
  })

  it('renders the nine 원본 blocks in order', () => {
    const { container } = renderAt('/tickets/jekyll')
    const order = [
      container.querySelector('img')!, // 1. 포스터 히어로
      screen.getByText('회차 선택'),
      screen.getByText('공연장'),
      screen.getByText('캐스팅'),
      screen.getByText('양도 방식'),
      screen.getByText('안전 거래 안내'),
      screen.getByText('결제 금액'),
      screen.getByText('제이엠'),
      screen.getByRole('button', { name: '148,000원 안전결제' }),
    ]
    const all = Array.from(container.querySelectorAll('*'))
    const positions = order.map((el) => all.indexOf(el))
    expect(positions.every((p) => p >= 0)).toBe(true)
    expect(positions).toEqual([...positions].sort((a, b) => a - b))
  })

  it('shows the poster hero backdrop and a sized poster', () => {
    const { container } = renderAt('/tickets/jekyll')
    expect(container.querySelector('[style*="poster-jekyll"]')).toBeInTheDocument()
    const poster = container.querySelector('img')!
    expect(poster).toHaveAttribute('width', '320')
    expect(poster).toHaveAttribute('height', '440')
    expect(poster.className).toContain('aspect-[2/3]')
  })

  it('selects a round without changing the price, and blocks 매물 없음 rounds', async () => {
    const user = userEvent.setup()
    renderAt('/tickets/jekyll')
    expect(screen.getByText('8월 · 매물 14건')).toBeInTheDocument()

    const first = screen.getByRole('button', { name: /8\/24 일/ })
    // 기본 선택은 이 매물이 걸린 회차 — 제목의 8/25와 어긋나지 않는다.
    const own = screen.getByRole('button', { name: /8\/25 월/ })
    const third = screen.getByRole('button', { name: /8\/27 수/ })
    const soldOut = screen.getByRole('button', { name: /8\/28 목/ })

    expect(own).toHaveAttribute('aria-pressed', 'true')
    expect(first).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByText(/8\/25\(월\) 19:30/)).toBeInTheDocument()
    expect(screen.getByText('D-1')).toBeInTheDocument()
    expect(soldOut).toBeDisabled()
    expect(soldOut).toHaveTextContent('매물 없음')

    // 다른 회차를 고르면 표시 회차만 바뀌고 결제 금액은 그대로다.
    await user.click(third)
    expect(third).toHaveAttribute('aria-pressed', 'true')
    expect(own).toHaveAttribute('aria-pressed', 'false')
    // 원본 `.showtime` 형식과 D-day 배지는 어느 회차를 골라도 유지된다.
    expect(screen.getByText(/8\/27\(수\) 19:30/)).toBeInTheDocument()
    expect(screen.getByText('D-3')).toBeInTheDocument()
    expect(screen.queryByText('D-1')).not.toBeInTheDocument()
    expect(screen.getByText('결제 금액').nextElementSibling).toHaveTextContent('148,000원')
  })

  it('selects a 양도 방식 without changing the price', async () => {
    const user = userEvent.setup()
    renderAt('/tickets/jekyll')
    // 칩은 원본처럼 두 줄이라 접근성 이름에 보조 문구가 함께 들어간다.
    const official = screen.getByRole('button', { name: /^공식 양도/ })
    const pickup = screen.getByRole('button', { name: /^직접 수령/ })
    expect(official).toHaveAttribute('aria-pressed', 'true')
    await user.click(pickup)
    expect(pickup).toHaveAttribute('aria-pressed', 'true')
    expect(official).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByText('결제 금액').nextElementSibling).toHaveTextContent('148,000원')
  })

  it('explains the 양도 방식 with the 공연 당일 12:00 deadline', () => {
    renderAt('/tickets/jekyll')
    expect(screen.getByText(/공연 당일 12:00까지 전달되고/)).toBeInTheDocument()
  })

  it('keeps the 정가 struck through and computes the discount from the two prices', () => {
    renderAt('/tickets/jekyll')
    const listPrice = screen.getByText('정가 (KOPIS 연동)').nextElementSibling!
    expect(listPrice.className).toContain('line-through')
    expect(screen.getByText('148,000원 (7.5% 할인)')).toBeInTheDocument()
  })

  it('carries the casting caveat and the 에스크로 block title', () => {
    renderAt('/tickets/jekyll')
    expect(
      screen.getByText('선택한 회차의 확정 캐스팅이며, 공연사 사정으로 변경될 수 있어요.'),
    ).toBeInTheDocument()
    expect(screen.getByText('KETIT 에스크로 안전결제')).toBeInTheDocument()
  })

  it('states the 정가 상한 and the 안전 거래 notes verbatim', () => {
    renderAt('/tickets/jekyll')
    expect(
      screen.getByText(/정가 160,000원보다 12,000원 낮아요\./),
    ).toHaveTextContent('개정 공연법에 따라 결제 총액은 정가를 초과할 수 없습니다.')
    expect(screen.getByText('앱 외부 송금은 금지돼요.')).toBeInTheDocument()
    expect(screen.getByText('대금은 공연 시작 후 안전하게 정산돼요.')).toBeInTheDocument()
  })

  it('links the seller card to the /my stub', () => {
    renderAt('/tickets/jekyll')
    expect(screen.getByText('제이엠').closest('a')).toHaveAttribute('href', '/my')
    expect(screen.getByText('★ 4.8')).toBeInTheDocument()
    expect(
      screen.getByText('휴대전화 본인인증 완료 · 누적 판매 14건 · 판매자 취소 0회'),
    ).toBeInTheDocument()
  })

  it('routes the action bar 관심 and 채팅 controls to their stub screens', () => {
    renderAt('/tickets/jekyll')
    expect(screen.getByRole('link', { name: '관심 티켓에 담기' })).toHaveAttribute('href', '/my')
    expect(screen.getByRole('link', { name: '1:1 채팅 · 가격제안' })).toHaveAttribute(
      'href',
      '/chat',
    )
  })

  it('buys through the fixed action bar CTA, which shows the total', async () => {
    const user = userEvent.setup()
    renderAt('/tickets/laughs')
    await user.click(screen.getByRole('button', { name: '181,000원 안전결제' }))
    expect(screen.getByRole('heading', { level: 1, name: '안전결제' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '181,000원 안전결제 승인하기' }))
    expect(screen.getByRole('heading', { level: 1, name: '거래 진행' })).toBeInTheDocument()
    expect(screen.getByText('뮤지컬 웃는 남자')).toBeInTheDocument()
  })
})
