import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import SearchDiscovery from './SearchDiscovery'
import { recentSearchLabel } from './recentSearchLabel'

describe('SearchDiscovery', () => {
  it('긴 최근 검색어가 화면 폭을 밀지 않고 말줄임 처리된다', () => {
    const query = '공백없이아주긴최근검색어'.repeat(20)
    render(
      <MemoryRouter>
        <SearchDiscovery recent={[query]} onSearch={vi.fn()} onRemove={vi.fn()} onClear={vi.fn()} />
      </MemoryRouter>,
    )

    const search = screen.getByRole('button', { name: '공백없이아주긴최근검...' })
    expect(search).toHaveClass('min-w-0', 'truncate')
    expect(search).toHaveAttribute('title', query)
    expect(search.parentElement).toHaveClass('min-w-0', 'max-w-full')
    expect(screen.getByRole('button', { name: `${query} 최근 검색어 삭제` })).toHaveClass('shrink-0')
  })

  it('최근 검색어 표시만 10글자로 줄이고 이모지는 자르지 않는다', () => {
    expect(recentSearchLabel('12345678901')).toBe('1234567890...')
    expect(recentSearchLabel('🎫'.repeat(11))).toBe(`${'🎫'.repeat(10)}...`)
    expect(recentSearchLabel('짧은 검색어')).toBe('짧은 검색어')
  })
})
