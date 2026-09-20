import { apiRequest, toQuery, type Page } from './client'
import { catalogApi } from './catalog'
import type { Listing } from './types'

export type OfferStatus = 'PENDING' | 'ACCEPTED' | 'PAID' | 'REJECTED' | 'WITHDRAWN' | 'EXPIRED'
export type OfferRole = 'BUYER' | 'SELLER'
export type PriceOffer = {
  priceOfferId: number; listingId: number; buyerId: number; buyerNickname: string; buyerReviewScore: number | null
  offeredPrice: number; status: OfferStatus; expiresAt: string | null; createdAt: string; updatedAt: string
}
export type OfferListing = Listing & { offerAvailable: boolean; minOfferedPrice: number | null; remainingOfferCount: number | null }
export type OfferFilters = { role: OfferRole; listingId?: number; status?: string; cursor?: string; limit?: number }
export const priceOffersApi = {
  listing: (token: string, id: number) => apiRequest<OfferListing>(`/api/listings/${id}`, { token }),
  /** 매물 응답이 공연 id만 주므로 제목은 여기서 읽는다. 공개 조회라 토큰이 필요 없다. */
  performanceTitle: async (_token: string, performanceId: number) =>
    (await catalogApi.performance(performanceId)).title,
  list: (token: string, filters: OfferFilters) => apiRequest<Page<PriceOffer>>(`/api/price-offers${toQuery(filters)}`, { token }),
  create: (token: string, listingId: number, offeredPrice: number) => apiRequest<PriceOffer>('/api/price-offers', { method: 'POST', token, body: { listingId, offeredPrice } }),
  accept: (token: string, id: number, listingVersion: number) => apiRequest<{ priceOfferId: number; status: 'ACCEPTED'; expiresAt: string; listingVersion: number }>('/api/price-offers/' + id + '/accept', { method: 'POST', token, body: { listingVersion } }),
  reject: (token: string, id: number) => apiRequest<unknown>(`/api/price-offers/${id}/reject`, { method: 'POST', token }),
  withdraw: (token: string, id: number) => apiRequest<unknown>(`/api/price-offers/${id}/withdraw`, { method: 'POST', token }),
}
