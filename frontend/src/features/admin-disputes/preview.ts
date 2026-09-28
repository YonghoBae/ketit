import { ApiError, type Order, type UserProfile } from '../../api'
import type { AdminDispute, AdminDisputeApi, QueueItem } from './api'

export function createAdminPreview() {
  const items = new Map<number, AdminDispute>([88, 89, 90].map((id) => [id, {
    id, orderId: id + 9000, reason: 'FALSE_ADJACENCY', description: '같은 열이라고 안내받았으나 실제로는 통로를 사이에 둔 좌석이었습니다. 증빙과 거래 내용을 확인해주세요.',
    status: 'OPEN', resolution: null, resolutionNote: null, version: 0, orderVersion: 2, resolvedBy: null,
    createdAt: '2026-09-03T10:00:00+09:00', resolvedAt: null,
    order: { id: id + 9000, status: 'DISPUTED', version: 2, totalAmount: 203000, sessionStartsAt: '2026-09-12T19:00:00+09:00' },
    evidence: [{ id: 301, originalName: '좌석_증빙_긴파일명_확인용.png', mimeType: 'image/png', size: 68, downloadUrl: `/api/disputes/${id}/evidence/301` }],
  }]))
  const control = { fault: '', empty: false }
  function fail(kind: string) {
    if (control.fault !== kind) return
    const status = /^(401|403|404)$/.test(kind) ? Number(kind) : 0
    throw new ApiError(status, status === 401 ? 'UNAUTHENTICATED' : status === 403 ? 'FORBIDDEN' : status === 404 ? 'DISPUTE_NOT_FOUND' : 'NETWORK_ERROR', '미리보기 오류')
  }
  const check = (kind: string) => { ['401', '403', '404', kind].forEach(fail) }
  const find = (id: number) => { const d = items.get(id); if (!d) throw new ApiError(404, 'DISPUTE_NOT_FOUND', '분쟁을 찾을 수 없습니다.'); return d }
  const api: AdminDisputeApi = {
    async list(_token, status, cursor) {
      check('목록')
      const matching = control.empty ? [] : [...items.values()].filter(i => i.status === status)
      const start = cursor === 'preview-page-2' ? 2 : 0
      const rows: QueueItem[] = matching.slice(start, start + 2).map(d => ({
        disputeId: d.id, orderId: d.orderId, reason: d.reason, status: d.status, resolution: d.resolution,
        version: d.version, orderStatus: d.order.status, orderVersion: d.orderVersion,
        buyerId: 4021, buyerNickname: '콘서트가자', sellerId: 3110, sellerNickname: '티켓정리', totalAmount: 203000, deliveryMethod: 'SHIPPING',
        performanceTitle: `예시 공연 ${d.id}`, sessionStartsAt: d.order.sessionStartsAt!, evidenceCount: { image: 1, video: 0 }, settlementState: null, refundState: null, createdAt: d.createdAt,
      }))
      const hasNext = matching.length > start + 2
      return { items: rows, nextCursor: hasNext ? 'preview-page-2' : null, hasNext }
    },
    async detail(_token, id) { check('상세'); return structuredClone(find(id)) },
    async order(_token, id) {
      check('주문')
      const d = [...items.values()].find(i => i.orderId === id)
      if (!d) throw new ApiError(404, 'ORDER_NOT_FOUND', '주문을 찾을 수 없습니다.')
      return { id, listingId: 7101, buyerId: 4021, sellerId: 3110, status: d.order.status, version: d.orderVersion, unitPrice: 100000, quantity: 2, shippingFee: 3000, totalAmount: 203000, pointsUsed: 0, cardChargedAmount: 203000 } satisfies Order
    },
    async user(_token, id) {
      check('회원')
      return { id, nickname: id === 4021 ? '구매자 예시' : '판매자 예시', email: 'preview@example.test', phoneNumber: null, phoneVerified: true, reviewScore: 4.5, encoreVibeScore: 42, pointBalance: 0, sellerStatus: 'ACTIVE', sellSuspendedUntil: null, sellerCancelledOrderCount: 0, reactivationPendingListingCount: 0, version: 0, profileImageUrl: null } satisfies UserProfile
    },
    async evidence() {
      check('증빙')
      const bytes = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII='), c => c.charCodeAt(0))
      return new Blob([bytes], { type: 'image/png' })
    },
    async chat(_token, id) {
      check('채팅')
      return { disputeId: id, roomId: 7000 + id, orderId: id + 9000,
        buyer: { userId: 4021, nickname: '구매자 예시' }, seller: { userId: 3110, nickname: '판매자 예시' },
        items: [
          { messageId: 2, senderId: 3110, senderRole: 'SELLER', senderNickname: '판매자 예시', type: 'TEXT', text: '티켓 정보는 안내드린 내용과 같습니다.', images: [], createdAt: '2026-09-03T10:02:00+09:00' },
          { messageId: 1, senderId: 4021, senderRole: 'BUYER', senderNickname: '구매자 예시', type: 'TEXT', text: '좌석이 연석이 아닌 것 같습니다.', images: [], createdAt: '2026-09-03T10:01:00+09:00' },
        ], nextCursor: null, hasNext: false }
    },
    async chatImage() { return new Blob([], { type: 'image/png' }) },
    async resolve(_token, id, body) {
      check('판정')
      const d = find(id)
      if (control.fault === 'version' || control.fault === 'orderVersion') {
        if (control.fault === 'version') d.version++
        else d.orderVersion++
        control.fault = ''
        throw new ApiError(409, 'VERSION_CONFLICT', '다른 관리자가 정보를 변경했습니다.')
      }
      if (d.status !== 'OPEN' || body.version !== d.version || body.orderVersion !== d.orderVersion) throw new ApiError(409, 'VERSION_CONFLICT', '최신 내용을 확인해주세요.')
      d.status = 'RESOLVED'; d.resolution = body.resolution; d.resolutionNote = body.note.trim() || null; d.resolvedBy = 9001; d.resolvedAt = '2026-09-03T11:00:00+09:00'; d.version++; d.orderVersion++; d.order.version = d.orderVersion
      d.order.status = body.resolution === 'BUYER_WON' ? 'REFUND_PENDING' : 'CONFIRMED'
      return { disputeId: id, status: 'RESOLVED', resolution: body.resolution, version: d.version }
    },
  }
  return { api, control, setFault(value: string) { control.fault = value }, setEmpty(value: boolean) { control.empty = value } }
}
