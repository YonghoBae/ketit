import { apiRequest, apiBlobRequest, toQuery, type Page } from './client'

export type ChatImage = { imageId: number; imageUrl: string; originalName: string; mimeType: string; size: number }
export type ChatMessage = { messageId: number; roomId: number; senderId: number; type: 'TEXT' | 'IMAGE'; text: string | null; images: ChatImage[]; createdAt: string }
export type ChatRoom = { roomId: number; listingId: number; listingType: string; listingStatus: string; unitPrice: number; faceValue: number; quantity: number; buyerId: number; sellerId: number; counterpartNickname: string; counterpartImageUrl: string | null; myRole: 'BUYER' | 'SELLER'; orderId: number; unreadCount: number; myLastReadMessageId: number | null; createdAt: string }
export type ChatRoomItem = Pick<ChatRoom, 'roomId' | 'listingId' | 'orderId' | 'myRole' | 'counterpartNickname' | 'counterpartImageUrl' | 'unreadCount'> & { performanceTitle: string; listingTitleSummary: string; counterpartReviewScore: number | null; canHide: boolean; lastMessage: { messageId: number; type: 'TEXT' | 'IMAGE'; preview: string; createdAt: string } | null }
export type MessageQuery = { cursor?: string; afterMessageId?: number; limit?: number }
export const chatApi = {
  rooms: (token: string, cursor?: string, hidden = false) => apiRequest<Page<ChatRoomItem>>(`/api/chat-rooms${toQuery({ cursor, limit: 20, hidden: hidden || undefined })}`, { token }),
  hideRoom: (token: string, id: number) => apiRequest<void>(`/api/chat-rooms/${id}`, { method: 'DELETE', token }),
  restoreRoom: (token: string, id: number) => apiRequest<void>(`/api/chat-rooms/${id}/restore`, { method: 'POST', token }),
  room: (token: string, id: number) => apiRequest<ChatRoom>(`/api/chat-rooms/${id}`, { token }),
  messages: (token: string, id: number, query: MessageQuery = {}) => apiRequest<Page<ChatMessage>>(`/api/chat-rooms/${id}/messages${toQuery({ limit: 20, ...query })}`, { token }),
  // skipAuthRefresh를 쓰지 않는다. apiRequest는 변경 요청의 401을 자동 재전송하지 않고
  // 토큰만 갱신한 뒤 AUTH_REFRESHED_RETRY_REQUIRED를 던진다 — 이중 전송 걱정 없이
  // 만료된 세션이 복구되고, 사용자는 쓰던 글을 그대로 둔 채 다시 보내면 된다.
  sendText: (token: string, id: number, text: string) => apiRequest<ChatMessage>(`/api/chat-rooms/${id}/messages`, { method: 'POST', token, body: { type: 'TEXT', text } }),
  sendImages: (token: string, id: number, images: readonly File[]) => {
    const body = new FormData()
    body.append('payload', new Blob([JSON.stringify({ type: 'IMAGE' })], { type: 'application/json' }))
    images.forEach(file => body.append('images', file))
    return apiRequest<ChatMessage>(`/api/chat-rooms/${id}/messages`, { method: 'POST', token, body })
  },
  markRead: (token: string, id: number, lastReadMessageId: number) => apiRequest<{ roomId: number; lastReadMessageId: number; unreadCount: number }>(`/api/chat-rooms/${id}/read`, { method: 'POST', token, body: { lastReadMessageId } }),
  image: (token: string, imageId: number) => apiBlobRequest(`/api/chat-images/${imageId}`, token),
}
