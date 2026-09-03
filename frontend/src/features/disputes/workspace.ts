import { ApiError, tradeApi, type Dispute, type DisputeReason, type Order } from '../../api'
import { USE_MOCK_API } from '../../config/runtime'

const previewDisputes = new Map<number, Dispute>()

export function disputeToken(token: string | null) {
  return USE_MOCK_API ? 'preview-dispute' : token
}

export async function loadDisputeOrder(token: string, orderId: string): Promise<Order | null> {
  if (USE_MOCK_API) return null
  if (!/^[1-9]\d*$/.test(orderId)) throw new ApiError(404, 'ORDER_NOT_FOUND', '주문을 찾을 수 없습니다.')
  return tradeApi.order(token, Number(orderId))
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

export async function loadEvidence(token: string, disputeId: number, evidenceId: number) {
  if (!USE_MOCK_API) return tradeApi.disputeEvidence(token, disputeId, evidenceId)
  if (!previewDisputes.get(disputeId)?.evidence.some(item => item.id === evidenceId)) throw new ApiError(404, 'EVIDENCE_NOT_FOUND', '증빙을 찾을 수 없습니다.')
  return new Blob(['미리보기 증빙'])
}
