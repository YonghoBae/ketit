import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import OptionPicker from './OptionPicker'

const options = [
  { value: '7', label: '신한 자동결제', sub: '100576******8098' },
  { value: '8', label: '국민 카드', sub: '112233******4455' },
]
const props = { label: '자동결제 카드', placeholder: '카드를 선택하세요', options, sheetTitle: '카드 선택' }

describe('OptionPicker', () => {
  it('고르기 전에는 placeholder를 보여준다', () => {
    render(<OptionPicker {...props} value="" onPick={vi.fn()} />)
    expect(screen.getByRole('button', { name: /자동결제 카드/ })).toHaveTextContent('카드를 선택하세요')
  })

  it('고른 뒤에는 그 라벨과 부가 정보를 보여준다', () => {
    render(<OptionPicker {...props} value="7" onPick={vi.fn()} />)
    const trigger = screen.getByRole('button', { name: /자동결제 카드/ })
    expect(trigger).toHaveTextContent('신한 자동결제')
    expect(trigger).toHaveTextContent('100576******8098')
  })

  it('눌러서 시트를 열고 고르면 값을 넘기고 시트가 닫힌다', async () => {
    const onPick = vi.fn()
    const user = userEvent.setup()
    render(<OptionPicker {...props} value="" onPick={onPick} />)
    await user.click(screen.getByRole('button', { name: /자동결제 카드/ }))
    await user.click(await screen.findByRole('button', { name: /국민 카드/ }))
    expect(onPick).toHaveBeenCalledWith('8')
    expect(screen.queryByText('카드 선택')).not.toBeInTheDocument()
  })

  // 네이티브 select를 걷어내는 것이 이 부품의 목적이다. 하나라도 남으면 OS UI가 다시 뜬다.
  it('네이티브 select를 쓰지 않는다', () => {
    const { container } = render(<OptionPicker {...props} value="" onPick={vi.fn()} />)
    expect(container.querySelector('select')).toBeNull()
  })

  // aria-label을 걸면 버튼 글자를 덮어써 화면판독기가 고른 카드를 읽지 못한다.
  // toHaveTextContent는 보이는 글자만 보므로 이 회귀를 잡지 못한다.
  it('접근 가능한 이름에 라벨과 고른 값이 함께 들어간다', () => {
    render(<OptionPicker {...props} value="7" onPick={vi.fn()} />)
    expect(screen.getByRole('button', { name: '자동결제 카드 신한 자동결제100576******8098' })).toBeInTheDocument()
  })

  it('시트가 열리면 aria-expanded가 참이 된다', async () => {
    const user = userEvent.setup()
    render(<OptionPicker {...props} value="" onPick={vi.fn()} />)
    const trigger = screen.getByRole('button', { name: /^자동결제 카드/ })
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    await user.click(trigger)
    expect(trigger).toHaveAttribute('aria-expanded', 'true')
  })

  it('트리거는 44px 터치 영역을 지킨다', () => {
    render(<OptionPicker {...props} value="" onPick={vi.fn()} />)
    expect(screen.getByRole('button', { name: /자동결제 카드/ })).toHaveClass('min-h-12')
  })
})
