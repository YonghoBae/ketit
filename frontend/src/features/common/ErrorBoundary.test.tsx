import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ErrorBoundary from './ErrorBoundary'

function Boom({ explode }: { explode: boolean }) {
  if (explode) throw new Error('서버가 안 주기로 한 필드를 읽었다')
  return <p>정상 화면</p>
}

describe('ErrorBoundary', () => {
  // 리액트는 경계가 잡은 오류도 콘솔에 한 번 더 찍는다. 테스트 출력만 조용히 한다.
  beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => {}))
  afterEach(() => vi.restoreAllMocks())

  it('렌더 중 예외를 잡아 화면을 비우지 않는다', () => {
    render(<ErrorBoundary><Boom explode /></ErrorBoundary>)
    expect(screen.getByRole('alert')).toHaveTextContent('화면을 여는 중 문제가 생겼어요.')
    expect(screen.getByRole('button', { name: '다시 시도' })).toBeInTheDocument()
  })

  it('다시 시도를 누르면 같은 화면을 다시 그린다', () => {
    // 일시적 오류의 모양 — 원인이 사라진 뒤 다시 그리면 성공한다.
    let explodes = true
    function Flaky() {
      if (explodes) throw new Error('일시적 오류')
      return <p>정상 화면</p>
    }

    render(<ErrorBoundary><Flaky /></ErrorBoundary>)
    expect(screen.getByRole('alert')).toBeInTheDocument()

    explodes = false
    fireEvent.click(screen.getByRole('button', { name: '다시 시도' }))
    expect(screen.getByText('정상 화면')).toBeInTheDocument()
  })

  it('경로가 바뀌면 스스로 풀린다 — 한 화면의 오류가 다른 화면을 막지 않는다', () => {
    const { rerender } = render(
      <ErrorBoundary resetKey="/broken"><Boom explode /></ErrorBoundary>,
    )
    expect(screen.getByRole('alert')).toBeInTheDocument()

    rerender(<ErrorBoundary resetKey="/other"><Boom explode={false} /></ErrorBoundary>)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByText('정상 화면')).toBeInTheDocument()
  })

  it('예외가 없으면 아무것도 감싸지 않은 것처럼 그린다', () => {
    render(<ErrorBoundary><Boom explode={false} /></ErrorBoundary>)
    expect(screen.getByText('정상 화면')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
