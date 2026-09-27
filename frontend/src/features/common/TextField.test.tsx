import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import TextField from './TextField'

describe('TextField', () => {
  it('maxLength를 우회한 변경 값도 상태에 들어가기 전에 자른다', () => {
    function Controlled() {
      const [value, setValue] = useState('')
      return <TextField label="닉네임" value={value} maxLength={3} onChange={(event) => setValue(event.target.value)} />
    }
    render(<Controlled />)
    const input = screen.getByRole('textbox', { name: '닉네임' })

    fireEvent.change(input, { target: { value: '가나다라' } })

    expect(input).toHaveValue('가나다')
  })

  it('reveals and hides a password with a pressed-state button', () => {
    render(<TextField label="비밀번호" type="password" revealable value="secret12" onChange={() => {}} />)
    const input = screen.getByLabelText('비밀번호')
    const toggle = screen.getByRole('button', { name: '비밀번호 보기' })

    expect(input).toHaveAttribute('type', 'password')
    expect(toggle).toHaveAttribute('aria-pressed', 'false')
    expect(toggle).toHaveAttribute('type', 'button')
    expect(toggle.className).toContain('size-11')

    fireEvent.click(toggle)
    expect(input).toHaveAttribute('type', 'text')
    expect(toggle).toHaveAttribute('aria-pressed', 'true')

    fireEvent.click(toggle)
    expect(input).toHaveAttribute('type', 'password')
  })

  it('does not add a reveal button unless asked', () => {
    render(<TextField label="카드 비밀번호 앞 2자리" type="password" value="" onChange={() => {}} />)
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('단위와 보기 버튼이 함께 있으면 단위를 버튼 왼쪽에 세우고 둘 몫만큼 여백을 비운다', () => {
    const { container } = render(<TextField label="비밀번호" type="password" revealable suffix="자리" value="" onChange={() => {}} />)
    const input = screen.getByLabelText('비밀번호')
    const unit = container.querySelector('span[aria-hidden="true"]')

    expect(screen.getByRole('button', { name: '비밀번호 보기' })).toBeInTheDocument()
    expect(unit).toHaveTextContent('자리')
    expect(unit?.className).toContain('right-12')
    expect(input.className).toContain('pr-20')
  })

  /**
   * 가로로 나란한 두 칸(`층`·`열`)의 오류 문장 길이가 다르면, 그리드 항목이 줄 높이까지
   * 늘어나면서(`stretch`) 늘어난 몫이 입력 줄로 흘러 들어가 입력칸 크기·위치가 어긋났다.
   * jsdom은 레이아웃을 재지 못하므로 그 늘어남을 막는 클래스가 붙어 있는지로 지킨다.
   */
  it('오류 길이가 달라도 칸이 늘어나지 않게 위로 모아 붙인다', () => {
    render(<TextField label="층" error="층은 정수로 입력해주세요." value="" onChange={() => {}} />)
    expect(screen.getByLabelText('층').closest('div')?.className).toContain('content-start')
  })
})
