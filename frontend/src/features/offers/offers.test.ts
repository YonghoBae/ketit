import { afterEach, describe, expect, it, vi } from 'vitest'
import { createPreviewOffers } from './previewOffers'
import { canPayOffer, minimumOfferPrice, validateOffer } from './offerRules'
import { loadOffers } from './loadOffers'
import { ApiError } from '../../api/client'

afterEach(() => vi.useRealTimers())
describe('price offer rules and preview transitions', () => {
  it('rounds 10 percent up to 1000 and excludes the public price and non-integers', async () => {
    const item = await createPreviewOffers().listing('preview-buyer', 7101)
    expect(validateOffer('13000', item, [])).toContain('14,000')
    expect(validateOffer('14000', item, [])).toBe('')
    expect(validateOffer('14500', item, [])).toContain('1,000')
    expect(validateOffer('1e4', item, [])).toContain('정수')
    expect(validateOffer('100000', item, [])).toContain('공개 가격')
    expect(validateOffer('50000', { ...item, remainingOfferCount: null }, [])).not.toBe('')
  })
  it('uses the server minimum for both the hint and validation, falling back to the face-value formula', async () => {
    const item = await createPreviewOffers().listing('preview-buyer', 7101)
    expect(minimumOfferPrice({ ...item, faceValue: 132000, minOfferedPrice: null })).toBe(14000)
    const server = { ...item, faceValue: 132000, minOfferedPrice: 15000 }
    expect(minimumOfferPrice(server)).toBe(15000)
    expect(validateOffer('14000', server, [])).toBe('최소 제안가는 15,000원이에요.')
    expect(validateOffer('15000', server, [])).toBe('')
  })
  it('blocks own, Dutch and sold listings', async () => {
    const api = createPreviewOffers()
    for (const [token, id] of [['preview-seller', 7101], ['preview-buyer', 7102], ['preview-buyer', 7103]] as const) {
      expect((await api.listing(token, id)).offerAvailable).toBe(false)
      await expect(api.create(token, id, 50000)).rejects.toThrow()
    }
  })
  it('retains the lifetime limit after withdrawal and rejects a second pending offer', async () => {
    const api = createPreviewOffers()
    for (let attempt = 0; attempt < 3; attempt++) {
      const row = await api.create('preview-buyer', 7101, 50000)
      await expect(api.create('preview-buyer', 7101, 60000)).rejects.toThrow()
      await api.withdraw('preview-buyer', row.priceOfferId)
    }
    expect((await api.listing('preview-buyer', 7101)).remainingOfferCount).toBe(0)
    await expect(api.create('preview-buyer', 7101, 50000)).rejects.toThrow()
  })
  it('enforces ownership, captured listing version and terminal transitions', async () => {
    const api = createPreviewOffers()
    const offer = await api.create('preview-buyer', 7101, 50000)
    await expect(api.accept('preview-buyer', offer.priceOfferId, 0)).rejects.toMatchObject({ status: 403 })
    await expect(api.accept('preview-seller', offer.priceOfferId, 99)).rejects.toMatchObject({ code: 'VERSION_CONFLICT' })
    await api.accept('preview-seller', offer.priceOfferId, 0)
    const listing = await api.listing('preview-buyer', 7101)
    const row = (await api.list('preview-buyer', { role: 'BUYER' })).items[0]
    expect(listing.price).toBe(100000)
    expect(listing.status).toBe('RESERVED')
    expect(canPayOffer(row, listing, Date.now())).toBe(true)
    expect(canPayOffer(row, { ...listing, status: 'PAYMENT_PENDING' }, Date.now())).toBe(false)
    expect(canPayOffer(row, listing, Date.now() + 600001)).toBe(false)
    await expect(api.withdraw('preview-buyer', row.priceOfferId)).rejects.toMatchObject({ status: 409 })
    await expect(api.reject('preview-seller', row.priceOfferId)).rejects.toMatchObject({ status: 409 })
  })
  it('expires reservations without restoring the attempt or changing public price', async () => {
    vi.useFakeTimers()
    const api = createPreviewOffers()
    const row = await api.create('preview-buyer', 7101, 50000)
    await api.accept('preview-seller', row.priceOfferId, 0)
    vi.advanceTimersByTime(600001)
    const result = await loadOffers(api, 'preview-buyer', 'BUYER', 7101)
    expect(result.offers[0].status).toBe('EXPIRED')
    expect(result.listings[7101]).toMatchObject({ price: 100000, remainingOfferCount: 2, status: 'AVAILABLE' })
  })
  it('fetches all buyer cursors before filtering a listing and rejects broken cursors', async () => {
    const api = createPreviewOffers()
    const offer = await api.create('preview-buyer', 7101, 50000)
    const list = vi.fn().mockResolvedValueOnce({ items: [], hasNext: true, nextCursor: 'next' }).mockResolvedValueOnce({ items: [offer], hasNext: false, nextCursor: null })
    const result = await loadOffers({ ...api, list }, 'preview-buyer', 'BUYER', 7101)
    expect(result.offers).toHaveLength(1)
    expect(list.mock.calls[0][1]).toEqual({ role: 'BUYER', limit: 100 })
    expect(list.mock.calls[1][1]).toEqual({ role: 'BUYER', limit: 100, cursor: 'next' })
    list.mockResolvedValue({ items: [], hasNext: true, nextCursor: 'repeat' })
    await expect(loadOffers({ ...api, list }, 'preview-buyer', 'BUYER')).rejects.toThrow('끝까지')
  })
  it('retains offer history when a listing is no longer visible', async () => {
    const api = createPreviewOffers()
    const row = await api.create('preview-buyer', 7101, 50000)
    await api.reject('preview-seller', row.priceOfferId)
    const result = await loadOffers({ ...api, listing: async () => { throw new ApiError(404, 'LISTING_NOT_FOUND', '숨긴 매물') } }, 'preview-buyer', 'BUYER')
    expect(result.offers[0].status).toBe('REJECTED')
    expect(result.listings[7101]).toBeUndefined()
    expect(result.listingErrors[7101]).toBeInstanceOf(ApiError)
  })
})
