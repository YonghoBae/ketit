import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import ChoiceChips from './ChoiceChips'

const options = [['RESERVED', '지정석'], ['STANDING', '스탠딩']] as const

describe('ChoiceChips', () => {
  it('단일 선택은 radiogroup이고 고른 것만 checked다', () => {
    render(<ChoiceChips options={options} value="RESERVED" onToggle={vi.fn()} />)
    expect(screen.getByRole('radiogroup')).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: '지정석' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('radio', { name: '스탠딩' })).toHaveAttribute('aria-checked', 'false')
  })

  it('복수 선택은 group이고 pressed로 표시한다', () => {
    render(<ChoiceChips multiple options={options} value={['RESERVED']} onToggle={vi.fn()} />)
    expect(screen.getByRole('group')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /지정석/ })).toHaveAttribute('aria-pressed', 'true')
  })

  it('누르면 그 값을 넘긴다', async () => {
    const onToggle = vi.fn()
    render(<ChoiceChips options={options} value="RESERVED" onToggle={onToggle} />)
    await userEvent.click(screen.getByRole('radio', { name: '스탠딩' }))
    expect(onToggle).toHaveBeenCalledWith('STANDING')
  })

  // MOBILE_UI.md: 주요 버튼은 최소 44px
  it('칩은 44px 터치 영역을 지킨다', () => {
    render(<ChoiceChips options={options} value="RESERVED" onToggle={vi.fn()} />)
    expect(screen.getByRole('radio', { name: '지정석' })).toHaveClass('min-h-11')
  })
})
