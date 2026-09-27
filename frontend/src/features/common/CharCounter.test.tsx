import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import CharCounter from './CharCounter'

describe('CharCounter', () => {
  it('친 글자 수와 상한을 보여준다', () => {
    render(<CharCounter value="가나다" max={1000} />)
    expect(screen.getByText('3 / 1000')).toBeInTheDocument()
  })
  it('maxLength와 같은 UTF-16 코드유닛으로 센다 — 이모지 하나는 2다', () => {
    // 서버 @Size(=자바 String.length())도 같은 기준이다. 코드포인트로 세면
    // 화면은 통과시키고 서버가 거부하는 값이 생긴다.
    render(<CharCounter value="🎫" max={10} />)
    expect(screen.getByText('2 / 10')).toBeInTheDocument()
  })
})
