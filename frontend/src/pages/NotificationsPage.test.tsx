import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import NotificationsPage from './NotificationsPage'

const unread = { id: 9021, type: 'PURCHASE_DONE', refId: 9107, title: '결제가 완료되었습니다', body: '주문 상세에서 확인해 주세요.', readAt: null, createdAt: '2026-09-03T18:10:31+09:00' }
const read = { id: 8804, type: 'SETTLEMENT_PAID', refId: 9088, title: '정산이 완료되었습니다', body: '정산 이체가 완료되었습니다.', readAt: '2026-09-03T09:14:02+09:00', createdAt: '2026-09-03T08:41:18+09:00' }
const chat = { id: 9040, type: 'CHAT_MESSAGE_RECEIVED', refId: 7783, title: '판매자님의 새 메시지', body: '티켓 전달 장소를 확인해 주세요.', readAt: null, createdAt: '2026-09-03T18:11:31+09:00' }

afterEach(() => vi.unstubAllGlobals())

describe('NotificationsPage', () => {
  it('조회 실패를 빈 목록으로 표시하지 않고 재시도 성공 후에만 표시한다', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response('{}', { status: 500 })).mockResolvedValue(new Response(JSON.stringify({ items: [], nextCursor: null, hasNext: false, unreadCount: 0 }))))
    const user = userEvent.setup()
    render(<MemoryRouter><NotificationsPage /></MemoryRouter>)
    await screen.findByRole('alert')
    expect(screen.queryByText('받은 알림이 없습니다')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '다시 불러오기' }))
    expect(await screen.findByText('받은 알림이 없습니다')).toBeInTheDocument()
  })
  it('최신 알림과 전체 안 읽은 수를 표시하고 한 건을 명시적으로 읽음 처리한다', async () => {
    const requests: { url: string; init?: RequestInit }[] = []
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input); requests.push({ url, init })
      if (url.includes('/api/notifications/9021/read')) return new Response(JSON.stringify({ id: 9021, readAt: '2026-09-03T18:12:00+09:00', unreadCount: 0 }))
      if (url.includes('/api/notifications')) return new Response(JSON.stringify({ items: [unread, read], nextCursor: null, hasNext: false, unreadCount: 1 }))
      return new Response(null, { status: 404 })
    }))
    const user = userEvent.setup()
    render(<MemoryRouter><NotificationsPage /></MemoryRouter>)

    expect(await screen.findByText('안 읽은 알림 1개')).toBeInTheDocument()
    const first = screen.getAllByRole('listitem')[0]
    expect(within(first).getByText('결제가 완료되었습니다')).toBeInTheDocument()
    expect(within(first).getByLabelText('안 읽음')).toBeInTheDocument()
    expect(within(first).getByRole('link', { name: '관련 내용 보기' })).toHaveAttribute('href', '/trade/9107')

    await user.click(within(first).getByRole('button', { name: '읽음 처리' }))
    await waitFor(() => expect(requests.some(({ url, init }) => url.includes('/api/notifications/9021/read') && init?.method === 'POST')).toBe(true))
    expect(screen.getByText('안 읽은 알림 0개')).toBeInTheDocument()
    expect(within(first).queryByLabelText('안 읽음')).not.toBeInTheDocument()
  })

  it('판매 알림도 그 주문 상세로 이어진다', async () => {
    const sale = { id: 9030, type: 'SALE_DONE', refId: 9107, title: '티켓이 판매되었습니다', body: '매물이 200000원에 판매되었습니다.', readAt: null, createdAt: '2026-09-03T18:10:31+09:00' }
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ items: [sale], nextCursor: null, hasNext: false, unreadCount: 1 }))))
    render(<MemoryRouter><NotificationsPage /></MemoryRouter>)

    const item = (await screen.findAllByRole('listitem'))[0]
    expect(within(item).getByRole('link', { name: '관련 내용 보기' })).toHaveAttribute('href', '/trade/9107')
  })

  it('거래와 채팅 알림을 구분하고 채팅 알림은 해당 대화방으로 이어진다', async () => {
    const urls: string[] = []
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input); urls.push(url)
      const items = url.includes('category=CHAT') ? [chat] : [unread, chat]
      return new Response(JSON.stringify({ items, nextCursor: null, hasNext: false, unreadCount: 2, unreadTransactionCount: 1, unreadChatCount: 1 }))
    }))
    const user = userEvent.setup()
    render(<MemoryRouter><NotificationsPage /></MemoryRouter>)

    expect(await screen.findByRole('button', { name: '거래 1' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '채팅 1' }))
    await waitFor(() => expect(urls.some((url) => url.includes('category=CHAT'))).toBe(true))
    const item = screen.getByText('판매자님의 새 메시지').closest('li')!
    expect(within(item).getByRole('link', { name: '관련 내용 보기' })).toHaveAttribute('href', '/chat/7783')
  })

  it('안 읽음 필터와 커서를 조회 요청에 반영한다', async () => {
    const urls: string[] = []
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input); urls.push(url)
      if (url.includes('cursor=next')) return new Response(JSON.stringify({ items: [read], nextCursor: null, hasNext: false, unreadCount: 1 }))
      return new Response(JSON.stringify({ items: [unread], nextCursor: 'next', hasNext: true, unreadCount: 1 }))
    }))
    const user = userEvent.setup()
    render(<MemoryRouter><NotificationsPage /></MemoryRouter>)
    await screen.findByText('결제가 완료되었습니다')

    await user.click(screen.getByRole('button', { name: '안 읽음만' }))
    await waitFor(() => expect(urls.some((url) => url.includes('unreadOnly=true'))).toBe(true))
    await user.click(screen.getByRole('button', { name: '알림 더 보기' }))
    await waitFor(() => expect(urls.some((url) => url.includes('cursor=next'))).toBe(true))
    expect(screen.getByText('정산이 완료되었습니다')).toBeInTheDocument()
  })

  it('모든 알림을 읽음 처리하고 선택한 알림을 확인 후 삭제한다', async () => {
    const requests: { url: string; method?: string }[] = []
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input); requests.push({ url, method: init?.method })
      if (url.endsWith('/api/notifications/read-all')) return new Response(JSON.stringify({ unreadCount: 0 }))
      if (url.endsWith('/api/notifications/8804') && init?.method === 'DELETE') return new Response(JSON.stringify({ unreadCount: 0 }))
      return new Response(JSON.stringify({ items: [unread, read], nextCursor: null, hasNext: false, unreadCount: 1 }))
    }))
    const user = userEvent.setup()
    render(<MemoryRouter><NotificationsPage /></MemoryRouter>)

    await screen.findByText('안 읽은 알림 1개')
    await user.click(screen.getByRole('button', { name: '모두 읽음' }))
    expect(await screen.findByText('안 읽은 알림 0개')).toBeInTheDocument()
    expect(requests).toContainEqual(expect.objectContaining({ url: expect.stringContaining('/api/notifications/read-all'), method: 'POST' }))

    const settlement = screen.getByText('정산이 완료되었습니다').closest('li')!
    await user.click(within(settlement).getByRole('button', { name: '삭제' }))
    expect(screen.getByRole('heading', { name: '알림을 삭제할까요?' })).toBeInTheDocument()
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: '삭제' }))
    await waitFor(() => expect(screen.queryByText('정산이 완료되었습니다')).not.toBeInTheDocument())
    expect(requests).toContainEqual(expect.objectContaining({ url: expect.stringContaining('/api/notifications/8804'), method: 'DELETE' }))
  })
})
