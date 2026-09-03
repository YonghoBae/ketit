import { apiRequest, createIdempotencyKey, toQuery, type Page } from './client'
import type { AgentStatus, Listing, OrderStatus, OwnedListingFilters, OwnedListingPage } from './types'

export type AutomaticPurchase = {
  id: number; performanceId: number; sessionId: number | null; maxUnitPrice: number
  quantity: number; expiresAt: string; status: AgentStatus; version: number
}

export type PaymentMethod = {
  id: number
  issuerCode: string
  maskedNumber: string
  alias: string
  status: 'ACTIVE' | 'REVOKED'
  version: number
  revocation: 'NONE' | 'DEFERRED' | 'COMPLETED'
}

export type PaymentMethodRegistration = {
  cardNumber: string
  cardExpirationYear: string
  cardExpirationMonth: string
  cardPassword: string
  customerIdentityNumber: string
  issuerCode: string
  alias: string
}

export type PaymentMethodReplacement = Omit<PaymentMethodRegistration, 'issuerCode' | 'alias'> & {
  version: number
}

export type PaymentMethodRevocation = PaymentMethod & {
  terminatedAgentIds: number[]
  deferredAgentIds: number[]
}

export type Order = {
  id: number; listingId: number; buyerId: number; sellerId: number; status: OrderStatus
  unitPrice: number; quantity: number; shippingFee: number; totalAmount: number
  pointsUsed: number; cardChargedAmount: number; version: number
}

export type CheckoutPayment = {
  paymentKey?: string
  amount?: number
  deliveryMethod: string
  expectedUnitPrice: number
  pointsUsed?: number
}

export type OfferCheckoutPayment = Omit<CheckoutPayment, 'expectedUnitPrice'>

export type OcrAutofillResult = {
  performanceId: number | null
  performanceTitle: string | null
  sessionStartsAt: string | null
  seatType: 'RESERVED' | 'STANDING' | null
  seatGrade: string | null
  floor: number | null
  zone: string | null
  rowNo: string | null
  seatNumbers: number[] | null
  entryNo: number[] | null
  faceValue: number | null
}

export type PurchaseResult = {
  orderId: number | null
  orderStatus: OrderStatus | null
  paymentId: number
  paymentState: string
  listingId: number
  unitPrice: number
  quantity: number
  shippingFee: number
  totalAmount: number
  pointsUsed?: number
  deliveryMethod: string
  version?: number
}

type ListingBaseRequest = {
  performanceId: number
  sessionStartsAt: string
  quantity: number
  seatGrade: string
  delivery: ('PIN' | 'ONSITE' | 'SHIPPING' | 'OTHER')[]
  faceValue?: number
  zone?: string | null
  description?: string | null
}

type ReservedSeatRequest = {
  seatType: 'RESERVED'
  floor: number
  rowNo: string
  seatNumbers: number[]
  sellerAttestedAdjacent?: boolean
}

type StandingSeatRequest = {
  seatType: 'STANDING'
  entryNo: number[]
  sellerAttestedAdjacent?: false
}

type NormalPriceRequest = { type: 'NORMAL'; price: number; negotiable?: boolean }
type DutchPriceRequest = {
  type: 'DUTCH'
  dutch: {
    startPrice: number
    floorPrice: number
    stepAmount: number
    stepIntervalMin: number
    startedAt: string
  }
}

export type ListingCreateRequest = ListingBaseRequest &
  (ReservedSeatRequest | StandingSeatRequest) &
  (NormalPriceRequest | DutchPriceRequest)

export const listingApi = {
  create: (token: string, body: ListingCreateRequest) => apiRequest<Listing>('/api/listings', { method: 'POST', token, body }),
  get: (id: number) => apiRequest<Listing>(`/api/listings/${id}`),
  update: (token: string, id: number, body: Record<string, unknown>) => apiRequest<Listing>(`/api/listings/${id}`, { method: 'PATCH', token, body }),
  hide: (token: string, id: number, version: number) => apiRequest<{ listingId: number; status: string; deletedAt: string; version: number }>(`/api/listings/${id}/hide`, { method: 'POST', token, body: { version } }),
  remove: (token: string, id: number, version: number) => apiRequest<void>(`/api/listings/${id}${toQuery({ version })}`, { method: 'DELETE', token }),
  mine: (token: string, filters: OwnedListingFilters = {}) => apiRequest<OwnedListingPage>(`/api/listings/mine${toQuery(filters)}`, { token }),
  reactivate: (token: string, id: number, version: number) => apiRequest<Listing>(`/api/listings/${id}/reactivate`, { method: 'POST', token, body: { version } }),
  ocrAutofill: (token: string, image: File) => {
    const body = new FormData()
    body.set('image', image)
    return apiRequest<OcrAutofillResult>('/api/listings/ocr-autofill', { method: 'POST', token, body })
  },
}

export const tradeApi = {
  paymentMethods: (token: string) => apiRequest<Page<PaymentMethod>>('/api/payment-methods', { token }),
  registerPaymentMethod: (token: string, body: PaymentMethodRegistration, idempotencyKey: string) =>
    apiRequest<PaymentMethod>('/api/payment-methods/automatic', { method: 'POST', token, body, idempotencyKey }),
  updatePaymentMethod: (token: string, id: number, body: { version: number; alias: string } | PaymentMethodReplacement, idempotencyKey?: string) =>
    apiRequest<PaymentMethod>(`/api/payment-methods/${id}`, { method: 'PATCH', token, body, idempotencyKey }),
  removePaymentMethod: (token: string, id: number, version: number, idempotencyKey: string) =>
    apiRequest<PaymentMethodRevocation>(`/api/payment-methods/${id}${toQuery({ version })}`, { method: 'DELETE', token, idempotencyKey }),
  linkedAccounts: (token: string) => apiRequest<Record<string, unknown>>('/api/linked-accounts', { token }),
  createLinkedAccount: (token: string, body: Record<string, unknown>) => apiRequest<Record<string, unknown>>('/api/linked-accounts', { method: 'POST', token, body, idempotencyKey: createIdempotencyKey() }),
  verifyLinkedAccount: (token: string, id: number, code: string) => apiRequest<Record<string, unknown>>(`/api/linked-accounts/${id}/verify`, { method: 'POST', token, body: { code } }),
  automaticPurchases: (token: string, cursor?: string) => apiRequest<Page<AutomaticPurchase>>(`/api/automatic-purchases${toQuery({ cursor })}`, { token }),
  automaticPurchase: (token: string, id: number) => apiRequest<AutomaticPurchase>(`/api/automatic-purchases/${id}`, { token }),
  createAutomaticPurchase: (token: string, body: Record<string, unknown>) => apiRequest<AutomaticPurchase>('/api/automatic-purchases', { method: 'POST', token, body, idempotencyKey: createIdempotencyKey() }),
  updateAutomaticPurchase: (token: string, id: number, body: Record<string, unknown>) => apiRequest<AutomaticPurchase>(`/api/automatic-purchases/${id}`, { method: 'PATCH', token, body }),
  extendAutomaticPurchase: (token: string, id: number, body: Record<string, unknown>) => apiRequest<AutomaticPurchase>(`/api/automatic-purchases/${id}/extend`, { method: 'POST', token, body }),
  cancelAutomaticPurchase: (token: string, id: number, version: number) => apiRequest<void>(`/api/automatic-purchases/${id}${toQuery({ version })}`, { method: 'DELETE', token }),
  recreateAutomaticPurchase: (token: string, id: number) => apiRequest<AutomaticPurchase>(`/api/automatic-purchases/${id}/recreate`, { method: 'POST', token }),
  purchaseListing: (token: string, listingId: number, body: CheckoutPayment) => apiRequest<PurchaseResult>(`/api/listings/${listingId}/purchase`, { method: 'POST', token, body, idempotencyKey: createIdempotencyKey() }),
  purchaseOffer: (token: string, offerId: number, body: OfferCheckoutPayment) => apiRequest<PurchaseResult & { priceOfferId?: number }>(`/api/price-offers/${offerId}/purchase`, { method: 'POST', token, body, idempotencyKey: createIdempotencyKey() }),
  order: (token: string, id: number) => apiRequest<Order>(`/api/orders/${id}`, { token }),
  orders: (token: string, cursor?: string) => apiRequest<Page<Order>>(`/api/orders${toQuery({ cursor })}`, { token }),
  sellerOrders: (token: string, cursor?: string) => apiRequest<Page<Order>>(`/api/seller/orders${toQuery({ cursor })}`, { token }),
  markTicketSent: (token: string, id: number, version: number) => apiRequest<Order>(`/api/orders/${id}/ticket-sent`, { method: 'POST', token, body: { version } }),
  confirmOrder: (token: string, id: number, version: number) => apiRequest<Order>(`/api/orders/${id}/confirm`, { method: 'POST', token, body: { version } }),
  cancelOrder: (token: string, id: number, version: number) => apiRequest<Order>(`/api/orders/${id}/cancel`, { method: 'POST', token, body: { version } }),
  createDispute: (token: string, id: number, body: FormData) => apiRequest<Record<string, unknown>>(`/api/orders/${id}/disputes`, { method: 'POST', token, body }),
}
