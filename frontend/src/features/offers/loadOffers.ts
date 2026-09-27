import type { OfferListing, OfferRole, PriceOffer } from '../../api/priceOffers'
import { ApiError } from '../../api/client'
import type { OfferWorkspace } from './workspace'

export async function loadOffers(api: OfferWorkspace, token: string, role: OfferRole, listingId?: number) {
  const rows: PriceOffer[] = []
  const cursors = new Set<string>()
  let cursor: string | undefined
  do {
    const page = await api.list(token, { role, ...(role === 'SELLER' && listingId ? { listingId } : {}), limit: 100, ...(cursor ? { cursor } : {}) })
    rows.push(...page.items)
    if (!page.hasNext) break
    if (!page.nextCursor || cursors.has(page.nextCursor)) throw new Error('목록을 끝까지 확인하지 못했습니다. 다시 불러와주세요.')
    cursor = page.nextCursor; cursors.add(cursor)
  } while (cursor)
  const offers = [...new Map(rows.filter((row) => !listingId || row.listingId === listingId).map((row) => [row.priceOfferId, row])).values()]
  const listings: Record<number, OfferListing> = {}
  const listingErrors: Record<number, unknown> = {}
  for (const id of new Set([...offers.map((row) => row.listingId), ...(listingId ? [listingId] : [])])) {
    try { listings[id] = await api.listing(token, id) }
    catch (error) {
      // Hidden/deleted listings must not erase the buyer's offer history.
      if (!(error instanceof ApiError) || ![403, 404].includes(error.status)) throw error
      listingErrors[id] = error
    }
  }
  // 어느 공연인지 없으면 목록이 `매물 #9201`이 되어 무엇에 온 제안인지 알 수 없다.
  // 같은 공연이 여러 매물에 걸쳐도 한 번만 읽는다.
  const performances: Record<number, string> = {}
  for (const performanceId of new Set(Object.values(listings).map((row) => row.performanceId))) {
    try { performances[performanceId] = await api.performanceTitle(token, performanceId) }
    catch { /* 제목이 없어도 좌석·금액·다음 행동은 그대로 보여준다 */ }
  }
  return { offers, listings, listingErrors, performances }
}
