import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import MobileHeader from './MobileHeader'
import { UnreadNotificationsProvider } from '../features/notifications/UnreadNotifications'
import { notificationInboxWorkspace } from '../features/notifications/workspace'

afterEach(() => vi.restoreAllMocks())

function renderHeader() {
  return render(
    <MemoryRouter>
      <UnreadNotificationsProvider>
        <MobileHeader />
      </UnreadNotificationsProvider>
    </MemoryRouter>,
  )
}

describe('notification bell', () => {
  it('읽지 않은 알림이 있으면 빨간 표시와 개수를 포함한 이름을 보여준다', async () => {
    vi.spyOn(notificationInboxWorkspace, 'notifications').mockResolvedValue({
      items: [], nextCursor: null, hasNext: false, unreadCount: 3, unreadTransactionCount: 2, unreadChatCount: 1,
    })
    renderHeader()

    const link = await screen.findByRole('link', { name: '알림, 읽지 않은 알림 3개' })
    expect(link.querySelector('.bg-red-500')).not.toBeNull()
  })

  it('화면으로 돌아오면 안 읽은 수를 다시 확인하고 표시를 제거한다', async () => {
    const notifications = vi.spyOn(notificationInboxWorkspace, 'notifications')
      .mockResolvedValueOnce({ items: [], nextCursor: null, hasNext: false, unreadCount: 1, unreadTransactionCount: 0, unreadChatCount: 1 })
      .mockResolvedValue({ items: [], nextCursor: null, hasNext: false, unreadCount: 0, unreadTransactionCount: 0, unreadChatCount: 0 })
    renderHeader()
    await screen.findByRole('link', { name: '알림, 읽지 않은 알림 1개' })

    window.dispatchEvent(new Event('focus'))
    await waitFor(() => expect(screen.getByRole('link', { name: '알림' }).querySelector('.bg-red-500')).toBeNull())
    expect(notifications).toHaveBeenCalledTimes(2)
  })
})
