import { act, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import SearchField from './SearchField'

function ControlledSearch({ initial = '' }: { initial?: string }) {
  const [value, setValue] = useState(initial)
  return <><SearchField value={value} onChange={setValue} placeholder="검색" /><output>{value}</output></>
}

describe('SearchField', () => {
  it('API 상한보다 긴 값은 입력 상태에 저장하지 않는다', () => {
    render(<SearchField value="" onChange={vi.fn()} placeholder="검색" maxLength={3} />)
    const input = screen.getByRole('searchbox', { name: '공연 검색' })

    fireEvent.change(input, { target: { value: '가나다라' } })

    expect(input).toHaveValue('가나다')
  })

  it('keeps Korean composition local and commits only after composition ends', () => {
    vi.useFakeTimers()
    render(<ControlledSearch />)
    const input = screen.getByRole('searchbox', { name: '공연 검색' })

    fireEvent.compositionStart(input)
    fireEvent.change(input, { target: { value: 'ㄷ' } })
    fireEvent.change(input, { target: { value: '데이' } })
    act(() => vi.advanceTimersByTime(500))
    expect(screen.getByRole('status')).toHaveTextContent('')

    fireEvent.keyDown(input, { key: 'Enter', isComposing: true })
    expect(screen.getByRole('status')).toHaveTextContent('')

    fireEvent.compositionEnd(input, { data: '데이식스', target: { value: '데이식스' } })
    expect(screen.getByRole('status')).toHaveTextContent('데이식스')
    vi.useRealTimers()
  })

  it('debounces ordinary input and restores an externally changed query', () => {
    vi.useFakeTimers()
    const { rerender } = render(<SearchField value="" onChange={vi.fn()} placeholder="검색" />)
    const input = screen.getByRole('searchbox', { name: '공연 검색' })
    fireEvent.change(input, { target: { value: 'DAY6' } })
    expect(input).toHaveValue('DAY6')

    rerender(<SearchField value="웃는 남자" onChange={vi.fn()} placeholder="검색" />)
    expect(input).toHaveValue('웃는 남자')
    vi.useRealTimers()
  })

  it('지우기·실행 버튼은 아이콘이 작아도 44px 터치 상자를 갖는다', () => {
    // MOBILE_UI.md — 지우기는 28px, 실행은 36px 상자였다. 보이는 원·아이콘 크기는 그대로다.
    render(<ControlledSearch initial="웃는 남자" />)
    expect(screen.getByRole('button', { name: '검색어 지우기' })).toHaveClass('size-11')
    expect(screen.getByRole('button', { name: '검색 실행' })).toHaveClass('size-11')
  })
})
