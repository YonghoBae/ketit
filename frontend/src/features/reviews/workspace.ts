import { ApiError } from '../../api/client'
import { reviewsApi, type CreatedReview, type SellerReview } from '../../api/reviews'
import { USE_MOCK_API } from '../../config/runtime'

export function createReviewPreview(): typeof reviewsApi {
  const written = new Set<number>()
  const rows: SellerReview[] = Array.from({ length: 21 }, (_, i) => ({ id: 100 - i, reviewerNickname: `관람객${i + 1}`, score: 4, comment: i % 2 ? null : '좌석 안내가 정확했어요.', createdAt: '2026-09-01T10:00:00+09:00' }))
  return {
    me: async () => ({ id: 4021 }),
    order: async (_token, id) => {
      if (![9107, 9108, 9109].includes(id)) throw new ApiError(404, 'ORDER_NOT_FOUND', '주문을 찾을 수 없습니다.')
      return { id, status: id === 9108 ? 'PAID' : 'CONFIRMED', buyerId: id === 9109 ? 5000 : 4021, sellerId: 733, listing: { performanceId: 101, sessionStartsAt: '2026-10-11T18:00:00+09:00' } }
    },
    orders: async () => ({ items: [{ id: 9107, status: 'CONFIRMED', sellerId: 733, listing: { performanceTitle: 'KETIT 예시 공연' } }], nextCursor: null, hasNext: false }),
    performance: async id => {
      if (id !== 101) throw new ApiError(404, 'PERFORMANCE_NOT_FOUND', '공연을 찾을 수 없습니다.')
      return { id, title: 'KETIT 예시 공연' }
    },
    seller: async id => {
      if (![733, 734, 4021].includes(id)) throw new ApiError(404, 'USER_NOT_FOUND', '판매자를 찾을 수 없습니다.')
      return { id, nickname: id === 733 ? '예시 판매자' : id === 4021 ? '제이엠' : '첫 거래 판매자', reviewScore: id !== 733 ? null : written.size ? 4.2 : 4, encoreVibeScore: id !== 733 ? 50 : written.size ? 65 : 60, sellerStatus: 'ACTIVE', sellerCancelledOrderCount: 0 }
    },
    list: async (id, cursor) => {
      if (![733, 734, 4021].includes(id)) throw new ApiError(404, 'USER_NOT_FOUND', '판매자를 찾을 수 없습니다.')
      const start = cursor ? Number(cursor) : 0
      if (!Number.isInteger(start) || start < 0) throw new ApiError(400, 'MALFORMED_REQUEST', '페이지를 다시 조회해주세요.')
      const data = id !== 733 ? [] : rows
      return { items: structuredClone(data.slice(start, start + 20)), hasNext: data.length > start + 20, nextCursor: data.length > start + 20 ? String(start + 20) : null, reviewCount: data.length, reviewScore: id !== 733 ? null : written.size ? 4.2 : 4 }
    },
    create: async (_token, id, body): Promise<CreatedReview> => {
      if (id === 9109) throw new ApiError(403, 'FORBIDDEN', '구매자만 작성할 수 있습니다.')
      if (id !== 9107) throw new ApiError(409, 'ORDER_NOT_REVIEWABLE', '확정 주문에만 작성할 수 있습니다.')
      if (written.has(id)) throw new ApiError(409, 'REVIEW_ALREADY_EXISTS', '이미 리뷰를 작성했습니다.')
      if (!Number.isInteger(body.score) || body.score < 1 || body.score > 5 || (body.comment ?? '').length > 1000) throw new ApiError(422, 'VALIDATION_FAILED', '평점과 내용을 확인해주세요.')
      written.add(id)
      const row = { id: 154, reviewerNickname: '예시 구매자', score: body.score, comment: body.comment ?? null, createdAt: new Date().toISOString() }
      rows.unshift(row)
      // Fixed API response examples, never a frontend Vibe/average calculation.
      return { ...row, orderId: id, sellerId: 733, sellerReviewScore: 4.2, sellerEncoreVibeScore: 65 }
    },
  }
}
export const reviewWorkspace = USE_MOCK_API ? createReviewPreview() : reviewsApi
const completed = new Set<string>()
export const hasKnownReview = (token: string, id: number) => completed.has(`${token}:${id}`)
export const rememberReview = (token: string, id: number) => { completed.add(`${token}:${id}`) }
