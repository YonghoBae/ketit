export type SellerStatus = 'ACTIVE' | 'TEMPORARILY_SUSPENDED' | 'PERMANENTLY_SUSPENDED'
export type ListingStatus = 'AVAILABLE' | 'RESERVED' | 'PAYMENT_PENDING' | 'SUSPENDED_BY_POLICY' | 'SOLD'
export type OrderStatus = 'PAID' | 'TICKET_SENT' | 'CONFIRMED' | 'REFUND_PENDING' | 'CANCELLED' | 'DISPUTED' | 'REFUNDED'
export type AgentStatus = 'ACTIVE' | 'PAYMENT_PENDING' | 'DONE' | 'PAYMENT_FAILED' | 'PAYMENT_METHOD_INVALID' | 'CANCELLED' | 'EXPIRED'

export type UserProfile = {
  id: number
  nickname: string
  email: string
  phoneNumber: string | null
  phoneVerified: boolean
  reviewScore: number | null
  encoreVibeScore: number
  pointBalance: number
  sellerStatus: SellerStatus
  sellSuspendedUntil: string | null
  sellerCancelledOrderCount: number
  reactivationPendingListingCount: number
  version: number
}

export type PerformanceSummary = {
  id: number
  title: string
  genre: string
  venueName: string
  posterUrl: string | null
  startsOn: string
  endsOn: string
}

export type Listing = {
  listingId: number
  sellerId?: number
  performanceId: number
  sessionId: number
  sessionStartsAt: string
  type: 'NORMAL' | 'DUTCH'
  seatType: 'RESERVED' | 'STANDING'
  seatGrade: string
  floor: number | null
  zone: string | null
  rowNo: string | null
  quantity: number
  sellerAttestedAdjacent: boolean
  delivery: ('PIN' | 'ONSITE' | 'SHIPPING' | 'OTHER')[]
  seatNumbers?: number[] | null
  entryNo?: number[] | null
  price?: number | null
  currentUnitPrice: number
  faceValue: number
  discountRate?: number
  negotiable: boolean
  description?: string | null
  status: ListingStatus
  version: number
  createdAt: string
  dutch?: { startPrice: number; floorPrice: number; stepAmount: number; stepIntervalMin: number; startedAt: string; nextDropAt?: string | null; nextUnitPrice?: number | null } | null
  pricedAt?: string
}

export type ListingDetail = Listing & {
  sellerId: number
  sellerNickname: string
  sellerReviewScore: number | null
  offerAvailable: boolean
  minOfferedPrice: number | null
  remainingOfferCount: number | null
}

export type OwnedListing = Pick<Listing, 'listingId' | 'performanceId' | 'sessionStartsAt' | 'type' | 'quantity' | 'seatType' | 'seatGrade' | 'faceValue' | 'currentUnitPrice' | 'delivery' | 'status' | 'version' | 'createdAt'> & {
  performanceTitle: string
  deletedAt: string | null
  reservedBuyerId: number | null
  reservedUntil: string | null
}
export type OwnedListingFilters = { status?: ListingStatus; deleted?: boolean; cursor?: string; limit?: number }
export type OwnedListingPage = { items: OwnedListing[]; nextCursor: string | null; pricedAt: string }

export type ListingSummary = Omit<
  Listing,
  'sellerId' | 'seatNumbers' | 'entryNo' | 'price' | 'currentUnitPrice' | 'discountRate' | 'description'
> & {
  performanceTitle: string
  venueName: string
  unitPrice: number
}

export type PerformanceDetail = PerformanceSummary & {
  seatScale: number | null
  seatGradeParsed: boolean
  seatGradePrices: Record<string, number>
  sessionCount: number
}

export type PerformanceSession = {
  id: number
  performanceId: number
  startsAt: string
}
