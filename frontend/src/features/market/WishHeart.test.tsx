import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { expect, it, vi } from 'vitest'
import WishHeart from './WishHeart'

function Url() {
  return <span data-testid="url">{useLocation().pathname}</span>
}

function renderHeart(signedIn: boolean, onToggle = vi.fn()) {
  render(
    <MemoryRouter initialEntries={['/']}>
      <Url />
      <Routes>
        <Route path="/login" element={<p>로그인 화면</p>} />
        <Route
          path="/"
          element={<WishHeart performanceId={7} title="아이유 콘서트" signedIn={signedIn} wished={false} onToggle={onToggle} />}
        />
      </Routes>
    </MemoryRouter>,
  )
  return onToggle
}

it('비로그인에도 버튼이 보이고, 누르면 로그인으로 보낸다', async () => {
  const onToggle = renderHeart(false)
  const user = userEvent.setup()

  // 숨기면 기능이 있다는 사실 자체가 보이지 않는다.
  await user.click(screen.getByRole('button', { name: /아이유 콘서트 찜하기/ }))

  expect(screen.getByTestId('url')).toHaveTextContent('/login')
  expect(onToggle).not.toHaveBeenCalled()
})

it('로그인 상태면 그 자리에서 토글한다', async () => {
  const onToggle = renderHeart(true)
  const user = userEvent.setup()

  await user.click(screen.getByRole('button', { name: /아이유 콘서트 찜하기/ }))

  expect(onToggle).toHaveBeenCalledWith(7)
  expect(screen.getByTestId('url')).toHaveTextContent('/')
})

it('포스터 위에서 읽히되 흰 동그라미를 깔지 않는다', () => {
  const { container } = render(
    <MemoryRouter><WishHeart performanceId={1} title="테스트 공연" signedIn wished={false} onToggle={() => {}} /></MemoryRouter>,
  )
  const wrapper = container.firstElementChild as HTMLElement
  // 아이콘 자체에 흰 테두리와 그림자를 줘서 배경과 무관하게 윤곽이 선다.
  expect(wrapper.className).toContain('stroke:white')
  expect(wrapper.className).toContain('drop-shadow')
  // 흰 원을 되살리면 포스터 위에 흰 덩어리가 생겨 순위 숫자와 눈을 다툰다.
  expect(wrapper.className).not.toContain('bg-surface')
})
