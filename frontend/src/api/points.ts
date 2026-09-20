import { accountApi } from './account'
import { apiRequest, toQuery, type Page } from './client'

export type PointTransaction = {
  id: number
  amount: number
  reason: 'PENALTY_COMPENSATION' | 'PURCHASE_REDEMPTION' | 'REDEMPTION_REVERSED'
  refId: number
  createdAt: string
}
export const pointsApi = {
  balance: async (token: string) => (await accountApi.me(token)).pointBalance,
  list: (token: string, cursor?: string) => apiRequest<Page<PointTransaction>>(`/api/users/me/points${toQuery({ limit: 20, cursor })}`, { token }),
}
