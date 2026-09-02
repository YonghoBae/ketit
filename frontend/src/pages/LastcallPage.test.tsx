import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { expect, it } from 'vitest'
import App from '../App'
import { StoreProvider } from '../data/store'

it('supports direct lastcall entry and provides a working search exit', () => {
  render(<StoreProvider><MemoryRouter initialEntries={['/lastcall']}><App /></MemoryRouter></StoreProvider>)
  expect(screen.getByRole('heading', { name: '라스트콜' })).toBeInTheDocument()
  const nav = screen.getByRole('navigation', { name: '주요 화면' })
  expect(within(nav).getByRole('link', { name: '라스트콜' })).toHaveAttribute('aria-current', 'page')
  expect(document.title).toBe('라스트콜 · KETIT')
  fireEvent.click(within(screen.getByRole('main')).getByRole('link', { name: '티켓 검색' }))
  expect(screen.getByRole('main')).toHaveFocus()
  expect(screen.getByRole('heading', { name: '검색 · AI 필터' })).toBeInTheDocument()
})
