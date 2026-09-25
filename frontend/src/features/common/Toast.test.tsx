import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import Toast from './Toast'

describe('Toast', () => {
  it('메시지가 없어도 빈 라이브 영역을 그려 두고, 메시지가 오면 같은 노드에 글자만 넣는다', () => {
    // 영역을 메시지와 함께 새로 마운트하면 스크린리더가 첫 알림을 놓칠 수 있다.
    const onDone = vi.fn()
    const { rerender } = render(<Toast message="" onDone={onDone} />)
    const region = screen.getByRole('status')
    expect(region).toBeEmptyDOMElement()

    rerender(<Toast message="매물을 숨겼어요" onDone={onDone} />)
    expect(screen.getByRole('status')).toBe(region)
    expect(region).toHaveTextContent('매물을 숨겼어요')

    rerender(<Toast message="매물을 삭제했어요" onDone={onDone} />)
    expect(screen.getByRole('status')).toBe(region)
    expect(region).toHaveTextContent('매물을 삭제했어요')
  })

  it('정해진 시간이 지나면 onDone을 부른다', () => {
    vi.useFakeTimers()
    const onDone = vi.fn()
    render(<Toast message="저장했어요" onDone={onDone} duration={1000} />)
    vi.advanceTimersByTime(1200)
    expect(onDone).toHaveBeenCalledTimes(1)
    vi.useRealTimers()
  })
})
