import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, expect, it, vi } from 'vitest'
import MyHomePage from './MyHomePage'

const auth: { role: 'USER' | 'ADMIN' | null } = { role: 'USER' }

vi.mock('../../auth/AuthProvider', () => ({
  useAuth: () => ({ token: 'mock-token', role: auth.role, logout: vi.fn() }),
}))

function renderHome() {
  render(<MemoryRouter initialEntries={['/my']}><MyHomePage /></MemoryRouter>)
}

beforeEach(() => { auth.role = 'USER' })

it('hides the admin entry from regular members', async () => {
  renderHome()
  expect(await screen.findByRole('link', { name: /비밀번호 변경/ })).toBeInTheDocument()
  expect(screen.queryByRole('navigation', { name: '운영 관리' })).not.toBeInTheDocument()
})

it('links ADMIN accounts to the dispute queue from MY home', () => {
  auth.role = 'ADMIN'
  renderHome()
  expect(screen.getByRole('link', { name: /운영 관리/ })).toHaveAttribute('href', '/admin/disputes')
})
