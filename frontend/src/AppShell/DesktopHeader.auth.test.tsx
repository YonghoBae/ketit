import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router'
import { expect, it, vi } from 'vitest'
import DesktopHeader from './DesktopHeader'

const logout = vi.fn(() => new Promise<void>(() => undefined))

vi.mock('../auth/AuthProvider', () => ({
  useAuth: () => ({ token: 'access-token', logout }),
}))

function CurrentPath() {
  return <output aria-label="현재 경로">{useLocation().pathname}</output>
}

it('leaves a protected screen for home immediately when logging out', async () => {
  const user = userEvent.setup()
  render(
    <MemoryRouter initialEntries={['/my']}>
      <DesktopHeader />
      <CurrentPath />
    </MemoryRouter>,
  )

  await user.click(screen.getByRole('button', { name: '로그아웃' }))

  expect(logout).toHaveBeenCalledOnce()
  expect(screen.getByRole('status', { name: '현재 경로' })).toHaveTextContent('/')
})
