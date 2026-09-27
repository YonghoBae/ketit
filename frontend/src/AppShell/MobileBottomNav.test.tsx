import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider } from '../auth/AuthProvider'
import { chatWorkspace } from '../features/chat/workspace'
import { UnreadChatsProvider } from '../features/chat/UnreadChats'
import MobileBottomNav from './MobileBottomNav'

afterEach(() => vi.restoreAllMocks())

function LocationProbe() {
  const { pathname, search } = useLocation()
  return <output data-testid="location">{pathname + search}</output>
}

function renderNav(initialEntries = ['/']) {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={initialEntries}>
        <UnreadChatsProvider>
          <MobileBottomNav />
          <LocationProbe />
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
    // 150% 글꼴에서 옛 라벨 `마이페이지`가 칸 폭을 넘어 옆 탭과 겹쳤다. 더 큰 글꼴에 대비해 칸 안에서 자른다.
    vi.spyOn(chatWorkspace, 'rooms').mockResolvedValue({ items: [] as never, nextCursor: null, hasNext: false })
    renderNav()
    const label = (await screen.findByRole('link', { name: '마이페이지' })).lastElementChild
    expect(label).toHaveClass('max-w-full', 'truncate')
    expect(label).not.toHaveClass('whitespace-nowrap')
  })

  it('MY 탭은 `마이`로 보이고 보조기술에는 `마이페이지`로 읽힌다', async () => {
    // 보이는 글자로 시작하는 접근 이름이어야 음성 제어로 `마이`를 말해 누를 수 있다(WCAG 2.5.3).
    vi.spyOn(chatWorkspace, 'rooms').mockResolvedValue({ items: [] as never, nextCursor: null, hasNext: false })
    renderNav()
    const my = await screen.findByRole('link', { name: '마이페이지' })
    expect(my).toHaveAttribute('href', '/my')
    expect(my).toHaveTextContent(/^마이$/)
  })
})

describe('MobileBottomNav re-tap', () => {
  function emptyRooms() {
    vi.spyOn(chatWorkspace, 'rooms').mockResolvedValue({ items: [] as never, nextCursor: null, hasNext: false })
  }

  it('scrolls to the top instead of navigating when the current tab root is tapped again', async () => {
    emptyRooms()
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    renderNav(['/'])

    const notPrevented = fireEvent.click(await screen.findByRole('link', { name: '홈' }))

    expect(notPrevented).toBe(false)
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' })
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/$/)
  })

  it('jumps without animation when reduced motion is requested', async () => {
    emptyRooms()
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    const matchMedia = vi.fn().mockReturnValue({ matches: true })
    vi.stubGlobal('matchMedia', matchMedia)
    try {
      renderNav(['/chat'])
      fireEvent.click(await screen.findByRole('link', { name: '채팅' }))
      expect(matchMedia).toHaveBeenCalledWith('(prefers-reduced-motion: reduce)')
      expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'auto' })
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('still navigates from a query or a sub screen to the tab root', async () => {
    emptyRooms()
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    renderNav(['/agents?sub=ended'])

    fireEvent.click(await screen.findByRole('link', { name: '자동구매' }))

    expect(screen.getByTestId('location')).toHaveTextContent(/^\/agents$/)
    expect(scrollTo).not.toHaveBeenCalled()
  })

  it('marks the home tab on a home full view', async () => {
    emptyRooms()
    renderNav(['/ranking'])

    expect(await screen.findByRole('link', { name: '홈' })).toHaveAttribute('aria-current', 'page')
  })
})
