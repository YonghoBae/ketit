import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import App from '../../App'
import { StoreProvider } from '../../data/store'
import {
  addresses,
  initialAgents,
  initialOrders,
  paymentMethods,
  recentlyViewed,
  reviewCount,
  sellerListings,
  settlementAccount,
  wishlist,
} from '../../data/mockData'

function renderAt(path: string) {
  return render(
    <StoreProvider>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </StoreProvider>,
  )
}

describe('MY 홈', () => {
  it('shows the profile, real summary counts and the entry points to the ten sub screens', () => {
    renderAt('/my')
    expect(screen.getByText('제이엠')).toBeInTheDocument()
    expect(screen.getByText('리뷰 평점 ★ 4.8')).toBeInTheDocument()
    expect(screen.getByText(/78 \/ 100/)).toBeInTheDocument()
    expect(screen.getByText('정상 (ACTIVE)')).toBeInTheDocument()

    // 구매 2 = 주문 1 + ACTIVE 예약구매 1, 판매 3 = sellerListings
    const active = initialAgents.filter((a) => a.status === 'ACTIVE').length
    expect(screen.getByText(`전체 ${initialOrders.length + active}건 ›`)).toBeInTheDocument()
    expect(screen.getByText(`전체 ${sellerListings.length}건 ›`)).toBeInTheDocument()

    for (const to of [
      '/my/profile',
      '/my/wishlist',
      '/my/recent',
      '/my/reviews',
      '/my/purchases',
      '/my/sales',
      '/my/addresses',
      '/my/payments',
      '/my/notifications',
      '/my/support',
    ]) {
      expect(document.querySelector(`a[href="${to}"]`)).not.toBeNull()
    }
  })

  it('uses the real 후기 count (12), not the 14 the original screen hardcoded', () => {
    renderAt('/my')
    expect(screen.getByText(`${reviewCount}개 보기 ›`)).toBeInTheDocument()
    expect(screen.queryByText(/14개/)).not.toBeInTheDocument()
  })

  it('shows 정산 완료 0 because no listing is SOLD', () => {
    renderAt('/my')
    const cell = screen.getByText('정산 완료').parentElement as HTMLElement
    expect(within(cell).getByText('0')).toBeInTheDocument()
  })
})

describe('관심 티켓 · 최근 본 티켓', () => {
  it('lists every wishlist row with the price its source provides', () => {
    renderAt('/my/wishlist')
    expect(screen.getByRole('heading', { level: 1, name: '관심 티켓' })).toBeInTheDocument()
    expect(screen.getAllByRole('article')).toHaveLength(wishlist.length)
    // 역경매 줄은 역경매 현재가, 일반 줄은 티켓가
    expect(screen.getByText('178,000원')).toBeInTheDocument()
    expect(screen.getByText('↓ 다음 174,000원')).toBeInTheDocument()
    expect(screen.getByText('121,000원')).toBeInTheDocument()
  })

  it('removes a row when its heart is toggled off', async () => {
    const user = userEvent.setup()
    renderAt('/my/wishlist')
    await user.click(screen.getByRole('button', { name: 'DAY6 2026 WORLD TOUR 찜 해제' }))
    expect(screen.getAllByRole('article')).toHaveLength(wishlist.length - 1)
    expect(screen.queryByText('DAY6 2026 WORLD TOUR')).not.toBeInTheDocument()
  })

  it('removes and re-adds a ticket from 최근 본 티켓 (하트는 관심목록 소속에서 파생)', async () => {
    const user = userEvent.setup()
    renderAt('/my/recent')
    // `iu`는 찜 목록에 없다 — 최근 본 목록이 찜/미찜 두 상태를 모두 보인다.
    const heart = () => screen.getByRole('button', { name: /^IU THE GOLDEN HOUR 찜/ })
    expect(heart()).toHaveAttribute('aria-pressed', 'false')
    await user.click(heart())
    expect(heart()).toHaveAttribute('aria-pressed', 'true')
    await user.click(heart())
    expect(heart()).toHaveAttribute('aria-pressed', 'false')
  })

  it('shows both heart states on 최근 본 티켓', () => {
    renderAt('/my/recent')
    const hearts = screen.getAllByRole('button', { name: /찜/ })
    const on = hearts.filter((h) => h.getAttribute('aria-pressed') === 'true')
    expect(on.length).toBeGreaterThan(0)
    expect(on.length).toBeLessThan(hearts.length)
  })

  it('empties 최근 본 티켓 when 전체 삭제 is pressed', async () => {
    const user = userEvent.setup()
    renderAt('/my/recent')
    expect(screen.getAllByRole('article')).toHaveLength(recentlyViewed.length)
    await user.click(screen.getByRole('button', { name: '전체 삭제' }))
    expect(screen.queryAllByRole('article')).toHaveLength(0)
    expect(screen.getByText('최근 본 티켓이 없어요')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '매물 둘러보기' })).toHaveAttribute('href', '/')
  })
})

describe('구매·판매 내역', () => {
  it('derives the purchase list from orders plus ACTIVE agents', () => {
    renderAt('/my/purchases')
    const active = initialAgents.filter((a) => a.status === 'ACTIVE')
    expect(screen.getAllByRole('article')).toHaveLength(initialOrders.length + active.length)
    // 원시 enum은 화면 글자로 새어나가지 않는다 — 매핑된 한국어 문구만 그린다.
    expect(screen.getByText('양도 대기')).toBeInTheDocument()
    expect(screen.getByText('매칭 대기')).toBeInTheDocument()
    expect(screen.queryByText('PAID')).not.toBeInTheDocument()
    expect(screen.queryByText('ACTIVE')).not.toBeInTheDocument()
    expect(screen.queryByText('거래완료')).not.toBeInTheDocument()
  })

  it('never shows the same performance on two purchase rows', () => {
    renderAt('/my/purchases')
    const posters = screen
      .getAllByRole('article')
      .map((el) => el.querySelector('img')?.getAttribute('src'))
    expect(new Set(posters).size).toBe(posters.length)
  })

  it('filters the purchase list by tab', async () => {
    const user = userEvent.setup()
    renderAt('/my/purchases')
    await user.click(screen.getByRole('button', { name: /종료/ }))
    expect(screen.getByText('이 조건의 구매 내역이 없어요')).toBeInTheDocument()
  })

  it('derives 판매 내역 from sellerListings and shows 완료 0', () => {
    renderAt('/my/sales')
    expect(screen.getAllByRole('article')).toHaveLength(sellerListings.length)
    const sold = screen.getByRole('button', { name: /완료/ })
    expect(within(sold).getByText('0')).toBeInTheDocument()
  })

  it('shows what a normal listing was listed for, and its seat detail', () => {
    renderAt('/my/sales')
    expect(screen.getByText('149,000원')).toBeInTheDocument()
    expect(screen.getByText('R석 1층 12열 21번, 22번 · 연석 보증')).toBeInTheDocument()
  })
})

describe('내 정보 & 설정', () => {
  it('shows the profile form with a masked verification number', () => {
    renderAt('/my/profile')
    expect(screen.getByLabelText('닉네임')).toHaveValue('제이엠')
    expect(screen.getByLabelText('이메일 계정')).toHaveAttribute('readonly')
    expect(screen.getByText(/010-••••-4821/)).toBeInTheDocument()
  })

  it('lists both addresses with the default badge', () => {
    renderAt('/my/addresses')
    expect(screen.getByText('우리집 (기본 배송지)')).toBeInTheDocument()
    expect(screen.getByText('회사 (실물 티켓 수령)')).toBeInTheDocument()
    expect(screen.getByText('기본')).toBeInTheDocument()
  })

  it('actually edits an address from the 주소록 관리 screen', async () => {
    const user = userEvent.setup()
    renderAt('/my/addresses')
    await user.click(screen.getByRole('button', { name: '회사 (실물 티켓 수령) 수정' }))
    const label = screen.getByDisplayValue('회사 (실물 티켓 수령)')
    await user.clear(label)
    await user.type(label, '사무실')
    await user.click(screen.getByRole('button', { name: '저장' }))
    expect(screen.getByText('사무실')).toBeInTheDocument()
    expect(screen.queryByText('회사 (실물 티켓 수령)')).not.toBeInTheDocument()
  })

  it('refuses to save an address with an empty field', async () => {
    const user = userEvent.setup()
    renderAt('/my/addresses')
    await user.click(screen.getByRole('button', { name: '+ 배송지 추가' }))
    await user.click(screen.getByRole('button', { name: '저장' }))
    expect(screen.getByRole('alert')).toHaveTextContent('모두 입력해주세요')
    expect(screen.getAllByRole('button', { name: /수정$/ })).toHaveLength(addresses.length)
  })

  it('keeps exactly one 기본 배송지 after adding a new default', async () => {
    const user = userEvent.setup()
    renderAt('/my/addresses')
    await user.click(screen.getByRole('button', { name: '+ 배송지 추가' }))
    await user.type(screen.getByPlaceholderText('예: 우리집'), '본가')
    await user.type(screen.getByPlaceholderText(/서울특별시/), '부산광역시 해운대구 1')
    await user.type(screen.getByPlaceholderText(/제이엠/), '제이엠 · 010-1111-2222')
    await user.click(screen.getByRole('checkbox'))
    await user.click(screen.getByRole('button', { name: '저장' }))
    expect(screen.getByText('본가')).toBeInTheDocument()
    expect(screen.getAllByText('기본')).toHaveLength(1)
  })

  it('registers a card from a masked tail only', async () => {
    const user = userEvent.setup()
    renderAt('/my/payments')
    const before = screen.getAllByRole('listitem').length
    await user.click(screen.getByRole('button', { name: '+ 카드 추가' }))
    await user.type(screen.getByPlaceholderText('예: 국민카드'), '국민카드')
    await user.type(screen.getByPlaceholderText('0000'), '1234')
    await user.type(screen.getByPlaceholderText('KIM SSAFY'), 'kim ssafy')
    await user.type(screen.getByPlaceholderText('08/29'), '09/30')
    await user.click(screen.getByRole('button', { name: '카드 등록' }))
    expect(screen.getAllByRole('listitem')).toHaveLength(before + 1)
    expect(screen.getByText('•••• •••• •••• 1234')).toBeInTheDocument()
    // 주 결제 카드는 여전히 하나뿐이다.
    expect(screen.getAllByText('주 결제 카드')).toHaveLength(1)
  })

  it('refuses a card whose tail is not four digits', async () => {
    const user = userEvent.setup()
    renderAt('/my/payments')
    const before = screen.getAllByRole('listitem').length
    await user.click(screen.getByRole('button', { name: '+ 카드 추가' }))
    await user.type(screen.getByPlaceholderText('예: 국민카드'), '국민카드')
    await user.type(screen.getByPlaceholderText('0000'), '12')
    await user.type(screen.getByPlaceholderText('KIM SSAFY'), 'kim ssafy')
    await user.type(screen.getByPlaceholderText('08/29'), '09/30')
    await user.click(screen.getByRole('button', { name: '카드 등록' }))
    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(screen.getAllByRole('listitem')).toHaveLength(before)
  })

  it('says why 로그아웃 cannot happen instead of doing nothing', async () => {
    const user = userEvent.setup()
    renderAt('/my')
    await user.click(screen.getByRole('button', { name: '로그아웃' }))
    expect(screen.getByRole('status')).toHaveTextContent('로그인 세션')
  })

  it('never exposes more than a masked card tail', () => {
    renderAt('/my/payments')
    for (const method of paymentMethods) {
      expect(screen.getByText(method.maskedNumber)).toBeInTheDocument()
    }
    expect(screen.getByText(settlementAccount.maskedNumber, { exact: false })).toBeInTheDocument()
    // 7자리 이상 연속 숫자(카드 원문)나 CVC 라벨이 화면 어디에도 없어야 한다.
    const text = document.body.textContent ?? ''
    expect(text).not.toMatch(/\d{7,}/)
    expect(text).not.toMatch(/CVC|CVV/i)
  })

  it('toggles a notification setting locally', async () => {
    const user = userEvent.setup()
    renderAt('/my/notifications')
    const toggle = screen.getByRole('checkbox', { name: /예약구매 매칭 \/ 결제 알림/ })
    expect(toggle).toBeChecked()
    await user.click(toggle)
    expect(toggle).not.toBeChecked()
  })

  it('shows the support CTA and opens an FAQ answer', async () => {
    const user = userEvent.setup()
    renderAt('/my/support')
    expect(screen.getByRole('link', { name: '1:1 고객센터 상담 시작' })).toBeInTheDocument()
    await user.click(screen.getByText(/역경매 최저가 도달 후 유지/))
    expect(screen.getByText(/최저가에 도달하면/)).toBeVisible()
  })

  it('shows the trust level and both reviews', () => {
    renderAt('/my/reviews')
    expect(screen.getByText('KETIT Lv.42')).toBeInTheDocument()
    expect(screen.getByText(`받은 거래 후기 (${reviewCount}건)`)).toBeInTheDocument()
    expect(screen.getByText('민수 님')).toBeInTheDocument()
    expect(screen.getByText('카메라조아 님')).toBeInTheDocument()
  })
})
