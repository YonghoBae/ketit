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
