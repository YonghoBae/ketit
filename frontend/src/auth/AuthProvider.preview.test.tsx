import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { AuthProvider, useAuth } from './AuthProvider'

function Probe() {
  const auth = useAuth()
  return <><p>{auth.token ?? 'no-token'}</p><button onClick={() => void auth.logout()}>로그아웃</button></>
}
afterEach(() => { localStorage.clear(); vi.unstubAllGlobals() })
it.each([null, '{invalid', JSON.stringify({ accessToken: 'stale-test', refreshToken: 'stale-refresh' })])('isolates preview auth from saved session %s', (stored) => {
  if (stored !== null) localStorage.setItem('ketit.auth', stored)
  const fetcher = vi.fn()
  vi.stubGlobal('fetch', fetcher)
  render(<AuthProvider><Probe /></AuthProvider>)
  expect(screen.getByText('mock-token')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: '로그아웃' }))
  expect(screen.getByText('mock-token')).toBeInTheDocument()
  expect(fetcher).not.toHaveBeenCalled()
  expect(localStorage.getItem('ketit.auth')).toBe(stored)
})
