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

const submit = () => screen.getByRole('button', { name: '이 사유로 문제 신고 접수하기' })

describe('DisputePage', () => {
  it('takes 3 images and one MP4, rejects the rest, and drops one at a time', async () => {
    const user = userEvent.setup()
    renderAt('/trade/order-1/dispute')
    const input = screen.getByLabelText('증빙 파일 선택')
    const png = (name: string, mb = 0) =>
      new File([new Uint8Array(mb * 1024 * 1024)], name, { type: 'image/png' })
    const count = () => screen.getByText(/^사진 \d+\/3 · 동영상 \d+\/1$/).textContent

    await user.upload(input, [png('a.png'), png('b.png')])
    expect(count()).toBe('사진 2/3 · 동영상 0/1')

    // ESCROW-DISPUTE-003은 이미지 말고 MP4 1개도 받는다. accept="image/*"가 막고 있었다.
    await user.upload(input, [new File([new Uint8Array(8)], 'c.mp4', { type: 'video/mp4' })])
    expect(count()).toBe('사진 2/3 · 동영상 1/1')

    // MIME 거부 경로는 여기서 태우지 않는다 — accept 속성이 picker 단계에서
    // 이미 걸러 change 이벤트가 오지 않는다. 컴포넌트의 가드는 드래그·드롭과
    // `모든 파일`로 연 OS 다이얼로그 대비로 남긴다.
    await user.upload(input, [png('big.png', 6)])
    expect(screen.getByRole('alert')).toHaveTextContent('5MB를 넘어요')
    // 흰 배경 위 오렌지 글자는 3.05:1로 AA 미달이다 — 오렌지는 판, 글자는 ink.
    expect(screen.getByRole('alert')).toHaveClass('bg-orange-soft', 'text-ink')
    expect(screen.getByRole('alert')).not.toHaveClass('text-orange')
    expect(count()).toBe('사진 2/3 · 동영상 1/1')

    // 전에는 하나를 빼려면 전부 다시 골라야 했다.
    await user.click(screen.getByRole('button', { name: 'a.png 빼기' }))
    expect(count()).toBe('사진 1/3 · 동영상 1/1')
  })

  it('lists the five fixed reasons and the escrow hold warning', () => {
    renderAt('/trade/order-1/dispute')
    expect(
      screen.getByRole('heading', { level: 1, name: '거래 문제 신고 (분쟁)' }),
    ).toBeInTheDocument()
    expect(screen.getByText('에스크로 정산이 즉시 보류돼요')).toBeInTheDocument()
    expect(screen.getAllByRole('radio')).toHaveLength(5)
    expect(
      screen.getByRole('radio', { name: '허위 연석 (지정석 연석 보증 불일치)' }),
    ).toBeInTheDocument()
    expect(screen.getByText('증빙 첨부 (사진 3장 · 장당 5MB, 동영상 1개 · 30초 20MB)')).toBeInTheDocument()
    expect(screen.getByText('관리자 분쟁 조정 절차')).toBeInTheDocument()
  })

  it('preselects no reason and refuses a submission without one', async () => {
    const user = userEvent.setup()
    renderAt('/trade/order-1/dispute')
    for (const radio of screen.getAllByRole('radio')) expect(radio).not.toBeChecked()
    await user.click(submit())
    expect(screen.getByRole('alert')).toHaveTextContent('신고 사유를 선택해주세요.')
    // 상태는 그대로 — 화면도 그대로다.
    expect(submit()).toBeInTheDocument()
  })

  it('refuses a reason with no detail text', async () => {
    const user = userEvent.setup()
    renderAt('/trade/order-1/dispute')
    await user.click(screen.getByRole('radio', { name: '기한 내 티켓 미전달' }))
    await user.click(submit())
    expect(screen.getByRole('alert')).toHaveTextContent('상세 내용을 입력해주세요.')
    expect(submit()).toBeInTheDocument()
  })

  it('moves a PAID order to DISPUTED and returns to the trade screen', async () => {
    const user = userEvent.setup()
    renderAt('/trade/order-1/dispute')
    await user.click(screen.getByRole('radio', { name: '현장에서 입장 불가 / 무효 티켓' }))
    await user.type(screen.getByRole('textbox'), '입장이 거부됐어요.')
    await user.click(submit())
    expect(screen.getByRole('heading', { level: 1, name: '거래 진행' })).toBeInTheDocument()
    expect(screen.getByText('분쟁 조정 중 (DISPUTED)')).toBeInTheDocument()
    expect(screen.getByText('문제 신고가 접수됐어요')).toBeInTheDocument()
  })

  it('leaves a DISPUTED order with no confirm control and no way back out', async () => {
    const user = userEvent.setup()
    renderAt('/trade/order-1/dispute')
    await user.click(screen.getByRole('radio', { name: '기타 분쟁 사유' }))
    await user.type(screen.getByRole('textbox'), '기타 사유입니다.')
    await user.click(submit())
    expect(screen.queryByRole('button', { name: '구매확정하기' })).not.toBeInTheDocument()
    expect(
      screen.queryByRole('link', { name: '문제 신고' }),
    ).not.toBeInTheDocument()
    // 자동 구매확정 안내도 사라진다 (DISPUTED 동안 거부된다).
    expect(screen.queryByText('현장 입장 확인을 위함이며')).not.toBeInTheDocument()
  })

  it('keeps the escrow money held while DISPUTED', async () => {
    const user = userEvent.setup()
    renderAt('/trade/order-1/dispute')
    await user.click(screen.getByRole('radio', { name: '티켓 정보 불일치 또는 위조 티켓' }))
    await user.type(screen.getByRole('textbox'), '좌석이 달라요.')
    await user.click(submit())
    expect(screen.getByText('3. GETIT 대금 보관 (에스크로)').closest('li')).toHaveTextContent(
      '보관 중',
    )
    expect(screen.getByText('4. 구매확정 → 판매자 정산 (CONFIRMED)').closest('li')).toHaveTextContent(
      '대기',
    )
  })

  it('redirects an unknown order id to the market home', () => {
    renderAt('/trade/nope/dispute')
    expect(screen.getByRole('heading', { level: 1, name: '마켓' })).toBeInTheDocument()
  })
})
