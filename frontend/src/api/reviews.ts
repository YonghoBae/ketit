import { apiRequest, toQuery, type Page } from './client'
import type { OrderStatus, UserProfile } from './types'

export type SellerReview = { id: number; reviewerNickname: string; score: number; comment: string | null; createdAt: string }
export type ReviewPage = Page<SellerReview> & { reviewScore: number | null; reviewCount: number }
export type ReviewInput = { score: number; comment?: string }
export type CreatedReview = SellerReview & { orderId: number; sellerId: number; sellerReviewScore: number; sellerEncoreVibeScore: number }
export type ReviewOrder = { id: number; status: OrderStatus; buyerId: number; sellerId: number }
export type ReviewOrderItem = Pick<ReviewOrder, 'id' | 'status' | 'sellerId'> & { listing: { performanceTitle: string } }
export type ReviewSeller = Pick<UserProfile, 'id' | 'nickname' | 'reviewScore' | 'encoreVibeScore' | 'sellerStatus' | 'sellerCancelledOrderCount'>
export const reviewsApi = {
  me: (token: string) => apiRequest<Pick<UserProfile, 'id'>>('/api/users/me', { token }),
  order: (token: string, id: number) => apiRequest<ReviewOrder>(`/api/orders/${id}`, { token }),
  orders: (token: string, cursor?: string) => apiRequest<Page<ReviewOrderItem>>(`/api/orders${toQuery({ status: 'CONFIRMED', limit: 20, cursor })}`, { token }),
  list: (id: number, cursor?: string) => apiRequest<ReviewPage>(`/api/users/${id}/reviews${toQuery({ limit: 20, cursor })}`),
  seller: async (id: number): Promise<ReviewSeller> => {
    const { nickname, reviewScore, encoreVibeScore, sellerStatus, sellerCancelledOrderCount } = await apiRequest<ReviewSeller>(`/api/users/${id}`)
    return { id, nickname, reviewScore, encoreVibeScore, sellerStatus, sellerCancelledOrderCount }
  },
  create: (token: string, id: number, body: ReviewInput) => apiRequest<CreatedReview>(`/api/orders/${id}/reviews`, { method: 'POST', token, body }),
}
