import { accountApi, apiRequest, catalogApi, listingApi, toQuery, type Listing, type ListingCreateRequest, type OwnedListingFilters, type OwnedListingPage, type Page, type SellerStatus } from '../../api'

export type SellerEligibility = { userId: number; sellerStatus: SellerStatus; verifiedAccount: boolean; activeCard: boolean }
export const realListingWorkspace = {
  ocrAutofill: listingApi.ocrAutofill,
  performances: catalogApi.performances,
  performance: catalogApi.performance,
  sessions: catalogApi.sessions,
  seatGrades: catalogApi.seatGrades,
  get: listingApi.get,
  mine: listingApi.mine,
  create: (token: string, data: Record<string, unknown>) => listingApi.create(token, data as ListingCreateRequest),
  update: listingApi.update,
  hide: async (token: string, id: number, version: number) => { await listingApi.hide(token, id, version) },
  remove: listingApi.remove,
  reactivate: async (token: string, id: number, version: number) => { await listingApi.reactivate(token, id, version) },
  eligibility: async (token: string): Promise<SellerEligibility> => {
    const [user, accounts] = await Promise.all([
      accountApi.me(token),
      apiRequest<{ verified: { verified: boolean } | null }>('/api/linked-accounts', { token }),
    ])
    let cursor: string | undefined
    let activeCard = false
    const seen = new Set<string>()
    do {
      const page = await apiRequest<Page<{ status: string; revocation: string }>>(`/api/payment-methods${toQuery({ status: 'ACTIVE', limit: 100, cursor })}`, { token })
      activeCard = page.items.some((card) => card.status === 'ACTIVE' && card.revocation === 'NONE')
      if (activeCard || !page.nextCursor || seen.has(page.nextCursor)) break
      cursor = page.nextCursor
      seen.add(cursor)
    } while (cursor)
    return { userId: user.id, sellerStatus: user.sellerStatus, verifiedAccount: accounts.verified?.verified === true, activeCard }
  },
}
export type ListingWorkspace = typeof realListingWorkspace
export type { Listing, OwnedListingFilters, OwnedListingPage }
