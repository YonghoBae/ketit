import { apiRequest, toQuery, type Page } from './client'

export const chatApi = {
  // 채팅방은 주문 생성 트랜잭션에서 서버가 만든다. 구매 전 생성 API는 호출하지 않는다.
  rooms: (token: string, cursor?: string) => apiRequest<Page<Record<string, unknown>>>(`/api/chat-rooms${toQuery({ cursor })}`, { token }),
  room: (token: string, id: number) => apiRequest<Record<string, unknown>>(`/api/chat-rooms/${id}`, { token }),
  messages: (token: string, id: number, cursor?: string) => apiRequest<Page<Record<string, unknown>>>(`/api/chat-rooms/${id}/messages${toQuery({ cursor })}`, { token }),
  sendMessage: (token: string, id: number, content: string) => apiRequest<Record<string, unknown>>(`/api/chat-rooms/${id}/messages`, { method: 'POST', token, body: { content } }),
  markRead: (token: string, id: number) => apiRequest<void>(`/api/chat-rooms/${id}/read`, { method: 'POST', token }),
}
