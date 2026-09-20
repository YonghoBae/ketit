import type { OfferListing, PriceOffer } from '../../api/priceOffers'

export const offerLabels = { PENDING: '수락 대기', ACCEPTED: '수락 · 결제 대기', PAID: '결제 완료', REJECTED: '거절', WITHDRAWN: '철회', EXPIRED: '예약 만료' }
export function validateOffer(value: string, listing: OfferListing, offers: PriceOffer[]): string {
  if (!listing.offerAvailable) return '현재 이 매물에는 가격을 제안할 수 없습니다.'
  if (listing.remainingOfferCount === null) return '남은 제안 횟수를 다시 확인해주세요.'
  if (listing.remainingOfferCount <= 0) return '이 매물에는 최대 3회까지 제안할 수 있습니다. 철회해도 횟수는 복원되지 않습니다.'
  if (offers.some((offer) => offer.listingId === listing.listingId && offer.status === 'PENDING')) return '대기 중인 제안을 먼저 철회해주세요.'
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value)) || Number(value) % 1000 !== 0) return '제안가는 1,000원 단위의 정수로 입력해주세요.'
  const minimum = Math.ceil(listing.faceValue / 10000) * 1000
  if (Number(value) < minimum) return `최소 제안가는 ${minimum.toLocaleString('ko-KR')}원입니다.`
  if (Number(value) >= (listing.price ?? listing.currentUnitPrice)) return '현재 공개 가격보다 낮게 제안해주세요.'
  return ''
}
export function canPayOffer(offer: PriceOffer, listing: OfferListing, now: number) {
  return offer.status === 'ACCEPTED' && listing.status === 'RESERVED' && !!offer.expiresAt && Date.parse(offer.expiresAt) > now
}
