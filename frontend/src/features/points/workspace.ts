import { pointsApi, type PointTransaction } from '../../api/points'
import { USE_MOCK_API } from '../../config/runtime'

// Fixed response examples, never a client-side balance ledger.
export function createPointsPreview(): typeof pointsApi {
  const items: PointTransaction[] = Array.from({ length: 21 }, (_, i) => ({
    id: 401 - i, amount: i % 3 === 1 ? -5000 : i % 3 === 2 ? 5000 : 10000,
    reason: i % 3 === 1 ? 'PURCHASE_REDEMPTION' : i % 3 === 2 ? 'REDEMPTION_REVERSED' : 'PENALTY_COMPENSATION',
    refId: i % 3 === 0 ? 88 + i : 9101 + i,
    createdAt: new Date(Date.UTC(2026, 8, 3, 0, -i)).toISOString(),
  }))
  return {
    balance: async () => 70000,
    list: async (_token, cursor) => ({ items: structuredClone(cursor ? items.slice(20) : items.slice(0, 20)), hasNext: !cursor, nextCursor: cursor ? null : 'preview-next' }),
  }
}
export const pointsWorkspace = USE_MOCK_API ? createPointsPreview() : pointsApi
