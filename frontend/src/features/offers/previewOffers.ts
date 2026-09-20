import { ApiError } from '../../api'
import type { OfferFilters, OfferListing, OfferRole, PriceOffer } from '../../api/priceOffers'
import { previewListingWorkspace } from '../sell/previewListingWorkspace'
import { validateOffer } from './offerRules'

export function createPreviewOffers() {
  const rows: PriceOffer[] = []
  const listings = new Map<number, OfferListing>()
  let nextId = 10000
  const now = () => new Date().toISOString()
  const buyer = (token: string) => token === 'preview-seller' ? 1 : 40219
  async function listing(token: string, id: number): Promise<OfferListing> {
    let item = listings.get(id)
    if (!item) {
      const base = await previewListingWorkspace.get(id)
      item = { ...base, offerAvailable: true, minOfferedPrice: null, remainingOfferCount: null }
      listings.set(id, item)
    }
    for (const offer of rows.filter((row) => row.listingId === id && row.status === 'ACCEPTED')) {
      if (item.status === 'RESERVED' && Date.parse(offer.expiresAt!) <= Date.now()) {
        offer.status = 'EXPIRED'; offer.expiresAt = null; offer.updatedAt = now(); item.status = 'AVAILABLE'; item.version++
      }
    }
    const available = item.type === 'NORMAL' && item.negotiable && item.status === 'AVAILABLE' && item.sellerId !== buyer(token)
    return { ...item, offerAvailable: available, minOfferedPrice: available ? Math.ceil(item.faceValue / 10000) * 1000 : null,
      remainingOfferCount: available ? Math.max(0, 3 - rows.filter((row) => row.listingId === id && row.buyerId === buyer(token)).length) : null }
  }
  function owned(token: string, id: number, role: OfferRole) {
    const row = rows.find((offer) => offer.priceOfferId === id)
    if (!row) throw new ApiError(404, 'PRICE_OFFER_NOT_FOUND', '제안이 없습니다.')
    if (role === 'BUYER' ? row.buyerId !== buyer(token) : listings.get(row.listingId)?.sellerId !== buyer(token)) throw new ApiError(403, 'PRICE_OFFER_ACCESS_FORBIDDEN', '본인 제안만 처리할 수 있습니다.')
    if (row.status !== 'PENDING') throw new ApiError(409, 'PRICE_OFFER_NOT_TRANSITIONABLE', '이미 처리된 제안입니다.')
    return row
  }
  return {
    listing,
    async performanceTitle() { return 'KETIT 미리보기 공연' },
    async list(token: string, filters: OfferFilters) {
      for (const id of listings.keys()) await listing(token, id)
      const items = rows.filter((row) => (filters.role === 'BUYER' ? row.buyerId === buyer(token) : listings.get(row.listingId)?.sellerId === buyer(token)) &&
        (!filters.listingId || row.listingId === filters.listingId) && (!filters.status || filters.status.split(',').includes(row.status)))
        .sort((a, b) => b.offeredPrice - a.offeredPrice || a.createdAt.localeCompare(b.createdAt))
      return { items: structuredClone(items), nextCursor: null, hasNext: false }
    },
    async create(token: string, id: number, price: number) {
      const item = await listing(token, id)
      const message = validateOffer(String(price), item, rows.filter((row) => row.buyerId === buyer(token)))
      if (message) throw new ApiError(409, 'OFFER_NOT_ALLOWED', message)
      const row: PriceOffer = { priceOfferId: nextId++, listingId: id, buyerId: buyer(token), buyerNickname: '미리보기 구매자', buyerReviewScore: null, offeredPrice: price, status: 'PENDING', expiresAt: null, createdAt: now(), updatedAt: now() }
      rows.push(row); return structuredClone(row)
    },
    async accept(token: string, id: number, version: number) {
      const row = owned(token, id, 'SELLER'); const item = listings.get(row.listingId)!
      if (item.version !== version || item.status !== 'AVAILABLE') throw new ApiError(409, 'VERSION_CONFLICT', '매물 상태가 변경되었습니다.')
      row.status = 'ACCEPTED'; row.expiresAt = new Date(Date.now() + 600000).toISOString(); row.updatedAt = now()
      item.status = 'RESERVED'; item.version++
      rows.filter((other) => other.listingId === row.listingId && other.status === 'PENDING').forEach((other) => { other.status = 'REJECTED'; other.updatedAt = now() })
      return { priceOfferId: id, status: 'ACCEPTED' as const, expiresAt: row.expiresAt, listingVersion: item.version }
    },
    async reject(token: string, id: number) { const row = owned(token, id, 'SELLER'); row.status = 'REJECTED'; row.updatedAt = now() },
    async withdraw(token: string, id: number) { const row = owned(token, id, 'BUYER'); row.status = 'WITHDRAWN'; row.updatedAt = now() },
  }
}
