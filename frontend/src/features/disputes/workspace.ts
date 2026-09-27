import { ApiError, tradeApi, type Dispute, type DisputeReason, type MyDisputeItem, type Order, type Page } from '../../api'
import { USE_MOCK_API } from '../../config/runtime'
import { reviewWorkspace } from '../reviews/workspace'

const previewDisputes = new Map<number, Dispute>()

export function disputeToken(token: string | null) {
  return USE_MOCK_API ? 'preview-dispute' : token
}

/**
 * 숫자 주문번호는 목업에서도 API 계열 주문을 읽는다. 채팅방이 주는 번호(9107 등)는
 * 프로토타입 스토어에 없어서, 스토어만 보면 신고 화면이 주문을 못 찾고 홈으로 튕겼다.
 * 슬러그 주문(`jekyll` 등)은 여전히 스토어 몫이라 `null`을 돌려 화면이 스토어를 보게 한다.
 */
export async function loadDisputeOrder(token: string, orderId: string): Promise<Order | null> {
  if (!/^[1-9]\d*$/.test(orderId)) {
    if (USE_MOCK_API) return null
    throw new ApiError(404, 'ORDER_NOT_FOUND', '주문을 찾을 수 없습니다.')
  }
  if (!USE_MOCK_API) return tradeApi.order(token, Number(orderId))
  const preview = await reviewWorkspace.order(token, Number(orderId))
  const open = preview.status === 'PAID' || preview.status === 'TICKET_SENT' || preview.status === 'CONFIRMED'
  return {
    // 리뷰 미리보기의 listing은 공연 id·회차만 있는 요약이라 Order.listing으로 넘기지 않는다.
    ...preview, listing: undefined, listingId: 0, unitPrice: 0, quantity: 1, shippingFee: 0, totalAmount: 0,
    pointsUsed: 0, cardChargedAmount: 0, version: 0, allowedActions: open ? ['OPEN_DISPUTE'] : [],
  }
}

export async function createDispute(
  token: string,
  orderId: string,
  payload: { version: number; reason: DisputeReason; description: string },
  evidence: readonly File[],
): Promise<Dispute> {
  if (!USE_MOCK_API) {
    const body = new FormData()
    body.set('payload', new Blob([JSON.stringify(payload)], { type: 'application/json' }))
    evidence.forEach(file => body.append('evidence', file))
    return tradeApi.createDispute(token, Number(orderId), body)
  }
  const id = 88
  const result: Dispute = {
    id, orderId: 1, reason: payload.reason, description: payload.description,
    status: 'OPEN', resolution: null, version: 0, createdAt: new Date().toISOString(),
    evidence: evidence.map((file, index) => ({ id: 301 + index, originalName: file.name, mimeType: file.type as 'image/jpeg' | 'image/png' | 'video/mp4', size: file.size })),
    order: { id: 1, status: 'DISPUTED', version: payload.version + 1 },
  }
  previewDisputes.set(id, result)
  return structuredClone(result)
}

export async function loadDispute(token: string, disputeId: number): Promise<Dispute> {
  if (!USE_MOCK_API) return tradeApi.dispute(token, disputeId)
  const item = previewDisputes.get(disputeId)
  if (!item) throw new ApiError(404, 'DISPUTE_NOT_FOUND', '분쟁을 찾을 수 없습니다.')
  return structuredClone(item)
}

export async function loadMyDisputes(token: string, cursor?: string): Promise<Page<MyDisputeItem>> {
  if (!USE_MOCK_API) return tradeApi.disputes(token, cursor)
  const items = [...previewDisputes.values()]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    // 미리보기 분쟁에는 공연이 없다. 리뷰 미리보기와 같은 예시 공연명을 쓰고, 회차가 없으면 접수 시각으로 채운다.
    .map(({ id, orderId, reason, status, resolution, createdAt, order }) => ({
      id, orderId, reason, status, resolution, createdAt,
      performanceTitle: 'KETIT 예시 공연', sessionStartsAt: order.sessionStartsAt ?? createdAt,
    }))
  return { items, nextCursor: null, hasNext: false }
}

/**
 * 주문에 걸린 분쟁을 내 분쟁 목록에서 찾는다. 주문 상세의 `dispute` 요약은 아직 비어
 * 오고(항상 `null`), 분쟁 알림의 푸시 경로는 `/trade/{orderId}/dispute`라서 신고 화면이
 * 주문 번호만으로 분쟁을 찾아야 한다. 목록은 구매자 것뿐이므로(`ESCROW-DISPUTE-008`)
 * 판매자는 늘 `null`이다. 최신 접수순이라 앞쪽 몇 쪽이면 충분하다 — 끝까지 돌지 않는다.
 */
export async function findOrderDispute(token: string, orderId: number, maxPages = 5): Promise<number | null> {
  let cursor: string | undefined
  for (let page = 0; page < maxPages; page++) {
    const result = await loadMyDisputes(token, cursor)
    const hit = result.items.find(item => item.orderId === orderId)
    if (hit) return hit.id
    if (!result.hasNext || !result.nextCursor) return null
    cursor = result.nextCursor
  }
  return null
}

export async function loadEvidence(token: string, disputeId: number, evidenceId: number) {
  if (!USE_MOCK_API) return tradeApi.disputeEvidence(token, disputeId, evidenceId)
  if (!previewDisputes.get(disputeId)?.evidence.some(item => item.id === evidenceId)) throw new ApiError(404, 'EVIDENCE_NOT_FOUND', '증빙을 찾을 수 없습니다.')
  return new Blob(['미리보기 증빙'])
}
