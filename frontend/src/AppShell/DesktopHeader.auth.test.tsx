import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router'
import { beforeEach, expect, it, vi } from 'vitest'
import DesktopHeader from './DesktopHeader'

const logout = vi.fn(() => new Promise<void>(() => undefined))

vi.mock('../auth/AuthProvider', () => ({
  useAuth: () => ({ token: 'access-token', logout }),
}))

function CurrentPath() {
  return <output aria-label="현재 경로">{useLocation().pathname}</output>
}

function renderAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <DesktopHeader />
      <CurrentPath />
    </MemoryRouter>,
  )
}

beforeEach(() => { logout.mockClear() })

it('leaves a protected screen for home immediately once logout is confirmed', async () => {
  const user = userEvent.setup()
  renderAt('/my')

  await user.click(screen.getByRole('button', { name: '로그아웃' }))
  expect(logout).not.toHaveBeenCalled()
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: '로그아웃' }))

  expect(logout).toHaveBeenCalledOnce()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(screen.getByRole('status', { name: '현재 경로' })).toHaveTextContent('/')
})

it('asks once more before logging out, and cancelling does nothing', async () => {
  const user = userEvent.setup()
  renderAt('/my')

  await user.click(screen.getByRole('button', { name: '로그아웃' }))
  expect(screen.getByRole('dialog')).toHaveTextContent('로그아웃할까요?')
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: '취소' }))

  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(logout).not.toHaveBeenCalled()
  expect(screen.getByRole('status', { name: '현재 경로' })).toHaveTextContent('/my')
})
