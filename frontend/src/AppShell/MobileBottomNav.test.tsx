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
})
