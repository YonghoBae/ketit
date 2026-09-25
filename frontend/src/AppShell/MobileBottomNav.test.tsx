import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider } from '../auth/AuthProvider'
import { chatWorkspace } from '../features/chat/workspace'
import { UnreadChatsProvider } from '../features/chat/UnreadChats'
import MobileBottomNav from './MobileBottomNav'

afterEach(() => vi.restoreAllMocks())

function renderNav() {
  return render(
    <AuthProvider>
      <MemoryRouter>
        <UnreadChatsProvider>
          <MobileBottomNav />
        </UnreadChatsProvider>
      </MemoryRouter>
    </AuthProvider>,
  )
}

describe('MobileBottomNav chat unread indicator', () => {
  it('shows unread messages on the chat tab', async () => {
    vi.spyOn(chatWorkspace, 'rooms').mockResolvedValue({
      items: [{ unreadCount: 3 }, { unreadCount: 2 }] as never,
      nextCursor: null,
      hasNext: false,
    })

    renderNav()

    const chat = await screen.findByRole('link', { name: '채팅, 읽지 않은 메시지 5건' })
    expect(chat).toHaveAttribute('href', '/chat')
    expect(chat).toHaveTextContent('5')
  })

  it('keeps the chat tab unmarked when every room is read', async () => {
    vi.spyOn(chatWorkspace, 'rooms').mockResolvedValue({ items: [] as never, nextCursor: null, hasNext: false })

    renderNav()

    expect(await screen.findByRole('link', { name: '채팅' })).toHaveAttribute('href', '/chat')
    expect(screen.queryByText(/읽지 않은 메시지/)).not.toBeInTheDocument()
  })

  it('큰 글꼴에서도 탭 라벨이 자기 칸을 넘지 않는다', async () => {
    // 150% 글꼴에서 `마이페이지`가 칸 폭을 넘어 옆 탭과 겹쳤다. 문구는 그대로 두고 칸 안에서 자른다.
    vi.spyOn(chatWorkspace, 'rooms').mockResolvedValue({ items: [] as never, nextCursor: null, hasNext: false })
    renderNav()
    const label = (await screen.findByRole('link', { name: '마이페이지' })).lastElementChild
    expect(label).toHaveClass('max-w-full', 'truncate')
    expect(label).not.toHaveClass('whitespace-nowrap')
  })
})
