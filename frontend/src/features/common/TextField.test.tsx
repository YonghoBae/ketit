import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import TextField from './TextField'

describe('TextField', () => {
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
