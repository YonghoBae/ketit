import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import GenreChips from './GenreChips'

const options = [
  { value: '대중음악', label: '대중음악', count: 12 },
  { value: '연극', label: '연극', count: 41 },
  { value: '복합', label: '복합', count: 3 },
]

it('적재된 값을 건수 많은 순으로 그린다 — 하드코딩한 콘서트·뮤지컬이 아니다', () => {
  render(<GenreChips options={options} selected={[]} onToggle={vi.fn()} />)

  const group = screen.getByRole('group', { name: '장르' })
  const labels = within(group).getAllByRole('button').map((b) => b.textContent)
  expect(labels).toEqual(['연극41', '대중음악12', '복합3'])
  expect(within(group).queryByRole('button', { name: /콘서트|뮤지컬/ })).not.toBeInTheDocument()
})

it('고른 칩도 자리를 지킨다 — 선택할 때마다 줄 순서가 튀지 않는다', () => {
  const { rerender } = render(<GenreChips options={options} selected={[]} onToggle={vi.fn()} />)

  const group = screen.getByRole('group', { name: '장르' })
  const before = within(group).getAllByRole('button').map((b) => b.textContent)

  rerender(<GenreChips options={options} selected={['복합']} onToggle={vi.fn()} />)

  const after = within(group).getAllByRole('button').map((b) => b.textContent)
  expect(after).toEqual(before)
  expect(within(group).getByRole('button', { name: /복합/ })).toHaveAttribute('aria-pressed', 'true')
})

it('누르면 그 값을 그대로 돌려준다 — 단일·다중 선택은 화면이 정한다', async () => {
  const onToggle = vi.fn()
  const user = userEvent.setup()
  render(<GenreChips options={options} selected={[]} onToggle={onToggle} />)

  await user.click(screen.getByRole('button', { name: /연극/ }))

  expect(onToggle).toHaveBeenCalledWith('연극')
})

it('장르가 없으면 줄 자체를 그리지 않는다', () => {
  render(<GenreChips options={[]} selected={[]} onToggle={vi.fn()} />)

  expect(screen.queryByRole('group', { name: '장르' })).not.toBeInTheDocument()
})
