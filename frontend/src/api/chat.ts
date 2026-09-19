import { apiRequest, apiBlobRequest, toQuery, type Page } from './client'

export type ChatImage = { imageId: number; imageUrl: string; originalName: string; mimeType: string; size: number }
export type ChatMessage = { messageId: number; roomId: number; senderId: number; type: 'TEXT' | 'IMAGE'; text: string | null; images: ChatImage[]; createdAt: string }
export type ChatRoom = { roomId: number; listingId: number; listingType: string; listingStatus: string; unitPrice: number; faceValue: number; quantity: number; buyerId: number; sellerId: number; counterpartNickname: string; myRole: 'BUYER' | 'SELLER'; orderId: number; unreadCount: number; myLastReadMessageId: number | null; createdAt: string }
export type ChatRoomItem = Pick<ChatRoom, 'roomId' | 'listingId' | 'orderId' | 'myRole' | 'counterpartNickname' | 'unreadCount'> & { performanceTitle: string; listingTitleSummary: string; counterpartReviewScore: number | null; canHide: boolean; lastMessage: { messageId: number; type: 'TEXT' | 'IMAGE'; preview: string; createdAt: string } | null }
export type MessageQuery = { cursor?: string; afterMessageId?: number; limit?: number }
export const chatApi = {
  rooms: (token: string, cursor?: string) => apiRequest<Page<ChatRoomItem>>(`/api/chat-rooms${toQuery({ cursor, limit: 20 })}`, { token }),
  hideRoom: (token: string, id: number) => apiRequest<void>(`/api/chat-rooms/${id}`, { method: 'DELETE', token }),
  room: (token: string, id: number) => apiRequest<ChatRoom>(`/api/chat-rooms/${id}`, { token }),
  messages: (token: string, id: number, query: MessageQuery = {}) => apiRequest<Page<ChatMessage>>(`/api/chat-rooms/${id}/messages${toQuery({ limit: 20, ...query })}`, { token }),
  sendText: (token: string, id: number, text: string) => apiRequest<ChatMessage>(`/api/chat-rooms/${id}/messages`, { method: 'POST', token, body: { type: 'TEXT', text }, skipAuthRefresh: true }),
  sendImages: (token: string, id: number, images: readonly File[]) => {
    const body = new FormData()
    body.append('payload', new Blob([JSON.stringify({ type: 'IMAGE' })], { type: 'application/json' }))
    images.forEach(file => body.append('images', file))
    return apiRequest<ChatMessage>(`/api/chat-rooms/${id}/messages`, { method: 'POST', token, body, skipAuthRefresh: true })
  },
  markRead: (token: string, id: number, lastReadMessageId: number) => apiRequest<{ roomId: number; lastReadMessageId: number; unreadCount: number }>(`/api/chat-rooms/${id}/read`, { method: 'POST', token, body: { lastReadMessageId } }),
  image: (token: string, imageId: number) => apiBlobRequest(`/api/chat-images/${imageId}`, token),
}
