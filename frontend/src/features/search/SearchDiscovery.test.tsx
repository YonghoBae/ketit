import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import SearchDiscovery from './SearchDiscovery'
import { recentSearchLabel } from './recentSearchLabel'

describe('SearchDiscovery', () => {
  afterEach(() => { vi.useRealTimers() })

  it('임박 공연 칩은 임박 공연 화면으로 간다 — 오늘은 서울 기준 오늘 날짜를 명시한다', () => {
    // 서울 2026-09-26 00:30, UTC로는 아직 25일이다. 날짜가 UTC로 계산되면 하루 어긋난다.
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-09-25T15:30:00Z'))
    render(
      <MemoryRouter>
        <SearchDiscovery recent={[]} onSearch={vi.fn()} onRemove={vi.fn()} onClear={vi.fn()} />
      </MemoryRouter>,
    )

    expect(screen.getByRole('link', { name: '오늘 마감' })).toHaveAttribute('href', '/lastcall?view=calendar&date=2026-09-26')
    expect(screen.getByRole('link', { name: '이번 주 공연' })).toHaveAttribute('href', '/lastcall?view=list')
  })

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
