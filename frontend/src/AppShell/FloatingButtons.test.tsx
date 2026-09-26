import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { expect, it } from 'vitest'
import FloatingButtons from './FloatingButtons'

function renderButtons(latestViewed: { title: string; posterUrl: string | null } | null) {
  return render(<MemoryRouter><FloatingButtons latestViewed={latestViewed} /></MemoryRouter>)
}

it('챗봇 위, 최근 본·찜 바로가기 아래로 한 컨테이너에 쌓는다', () => {
  renderButtons(null)
  const chat = screen.getByRole('link', { name: 'AI 티켓 챗봇 열기' })
  const recent = screen.getByRole('link', { name: '최근 본·찜한 공연 보기' })

  expect(chat.parentElement).toBe(recent.parentElement)
  // 문서 순서가 곧 위→아래다. 맨 아래(관례 자리)가 최근 본이다.
  expect(chat.compareDocumentPosition(recent) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(chat).toHaveAttribute('href', '/search/chat')
  expect(recent).toHaveAttribute('href', '/my/wishlist?tab=viewed')
})

it('가장 최근 본 공연이 있으면 그 포스터를 썸네일로 보인다', () => {
  renderButtons({ title: '아이유 콘서트', posterUrl: 'https://example.com/iu.jpg' })
  const recent = screen.getByRole('link', { name: '최근 본·찜한 공연 보기' })
  expect(recent.querySelector('img')).not.toBeNull()
})

// 비로그인이거나 본 것이 없으면 썸네일 대신 아이콘이다. 링크는 같고 로그인은 RequireAuth가 맡는다.
it('최근 본 공연이 없으면 아이콘으로 두고 링크는 그대로다', () => {
  renderButtons(null)
  const recent = screen.getByRole('link', { name: '최근 본·찜한 공연 보기' })
  expect(recent.querySelector('img')).toBeNull()
  expect(recent.querySelector('svg')).not.toBeNull()
  expect(recent).toHaveAttribute('href', '/my/wishlist?tab=viewed')
})
