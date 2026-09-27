import type { ListingStatus } from '../../api/types'

/** 매물 상태의 화면 이름. 상태 어휘는 automatic-purchase-requirements.md §3이 정본이다 — 늘리지 않는다. */
export const listingStatusLabel: Record<ListingStatus, string> = {
  AVAILABLE: '구매 가능', RESERVED: '예약 중', PAYMENT_PENDING: '결제 진행 중',
  SUSPENDED_BY_POLICY: '판매 중지', SOLD: '판매 완료',
}
