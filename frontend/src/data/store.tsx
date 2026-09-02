import { createContext, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  addresses as addressFixtures,
  agentFromDraft,
  chatMessages as chatMessageFixtures,
  chatThreads as chatThreadFixtures,
  initialAgents,
  initialOrders,
  paymentMethods as paymentMethodFixtures,
  priceOffers as priceOfferFixtures,
  recentlyViewed as recentlyViewedFixtures,
  reverseListings as reverseListingFixtures,
  sellerListings as sellerListingFixtures,
  targetReservations as targetReservationFixtures,
  tickets as ticketFixtures,
  wishlist as wishlistFixtures,
  type Address,
  type Agent,
  type AgentDraft,
  type ChatMessage,
  type ChatThread,
  type Order,
  type PaymentMethod,
  type PriceOffer,
  type ReverseListing,
  type SellerListing,
  type TargetReservation,
  type Ticket,
  type TicketRef,
} from './mockData'

/** 더치옥션 매물을 함께 만들 때의 가격 조건. 없으면 일반 매물이다. */
export type SellerListingDraft = Omit<SellerListing, 'id' | 'status' | 'reverseListingId'> & {
  reverse?: Omit<ReverseListing, 'id' | 'ticketId' | 'status'>
}

/** `maxTotal`은 store가 계산한다 — 금액 계산의 진실 원본을 화면에 두지 않는다. */
export type TargetReservationDraft = Omit<TargetReservation, 'id' | 'status' | 'maxTotal'>

type Store = {
  tickets: Ticket[]
  agents: Agent[]
  orders: Order[]
  chatThreads: ChatThread[]
  chatMessages: ChatMessage[]
  priceOffers: PriceOffer[]
  wishlist: TicketRef[]
  recentlyViewed: TicketRef[]
  sellerListings: SellerListing[]
  reverseListings: ReverseListing[]
  targetReservations: TargetReservation[]
  addresses: Address[]
  paymentMethods: PaymentMethod[]
  getTicket(id: string): Ticket | undefined
  getOrder(id: string): Order | undefined
  addAgent(draft: AgentDraft): Agent
  /** ACTIVE 예약구매만 멈춘다. 다른 상태는 그대로 둔다. */
  pauseAgent(agentId: string): void
  createOrder(ticketId: string): Order
  confirmOrder(orderId: string): void
  disputeOrder(orderId: string): void
  sendMessage(threadId: string, text: string): void
  createPriceOffer(threadId: string, pricePerTicket: number): PriceOffer | undefined
  acceptPriceOffer(offerId: string): void
  toggleWishlist(ticketId: string): void
  clearRecentlyViewed(): void
  addSellerListing(draft: SellerListingDraft): SellerListing
  addTargetReservation(draft: TargetReservationDraft): TargetReservation
  cancelTargetReservation(id: string): void
  addAddress(draft: Omit<Address, 'id'>): Address
  updateAddress(id: string, patch: Partial<Omit<Address, 'id'>>): void
  removeAddress(id: string): void
  /** 카드 원문·CVC는 받지 않는다. 마스킹된 표기만 저장한다. */
  addPaymentMethod(draft: Omit<PaymentMethod, 'id'>): PaymentMethod
  removePaymentMethod(id: string): void
}

/** 기본 배송지는 항상 정확히 하나다 — 목록 어디를 고쳐도 이 규칙으로 다시 정리한다. */
function normalizeDefault(list: Address[], preferredId?: string): Address[] {
  if (list.length === 0) return list
  const winner = list.find((a) => a.id === preferredId) ?? list.find((a) => a.isDefault) ?? list[0]
  return list.map((a) => ({ ...a, isDefault: a.id === winner.id }))
}

const StoreContext = createContext<Store | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [agents, setAgents] = useState<Agent[]>(initialAgents)
  const [orders, setOrders] = useState<Order[]>(initialOrders)
  const [messages, setMessages] = useState<ChatMessage[]>(chatMessageFixtures)
  const [offers, setOffers] = useState<PriceOffer[]>(priceOfferFixtures)
  const [wishlist, setWishlist] = useState<TicketRef[]>(wishlistFixtures)
  const [recentlyViewed, setRecentlyViewed] = useState<TicketRef[]>(recentlyViewedFixtures)
  const [sellerListings, setSellerListings] = useState<SellerListing[]>(sellerListingFixtures)
  const [reverseListings, setReverseListings] = useState<ReverseListing[]>(reverseListingFixtures)
  const [targetReservations, setTargetReservations] =
    useState<TargetReservation[]>(targetReservationFixtures)
  const [addressList, setAddressList] = useState<Address[]>(addressFixtures)
  const [methods, setMethods] = useState<PaymentMethod[]>(paymentMethodFixtures)

  // 한 핸들러에서 두 번 불려도 충돌하지 않도록 배열 길이가 아니라 단조 카운터로 만든다.
  const seq = useRef(0)
  const nextId = (prefix: string) => `${prefix}-new-${++seq.current}`

  const value = useMemo<Store>(() => {
    const getTicket = (id: string) => ticketFixtures.find((t) => t.id === id)

    return {
      tickets: ticketFixtures,
      agents,
      orders,
      chatThreads: chatThreadFixtures,
      chatMessages: messages,
      priceOffers: offers,
      wishlist,
      recentlyViewed,
      sellerListings,
      reverseListings,
      targetReservations,
      addresses: addressList,
      paymentMethods: methods,
      getTicket,
      getOrder: (id) => orders.find((o) => o.id === id),
      addAgent(draft) {
        const agent = agentFromDraft(draft, agents.length + 1)
        setAgents((prev) => [agent, ...prev])
        return agent
      },
      pauseAgent(agentId) {
        setAgents((prev) =>
          prev.map((a) =>
            a.id === agentId && a.status === 'ACTIVE' ? { ...a, status: 'PAUSED' } : a,
          ),
        )
      },
      createOrder(ticketId) {
        const ticket = getTicket(ticketId)
        if (!ticket) throw new Error(`unknown ticket: ${ticketId}`)
        const order: Order = {
          id: `order-${orders.length + 1}`,
          ticketId,
          status: 'PAID',
          method: '현대카드 •••• 4921',
          amount: ticket.price,
          deliveryFee: ticket.deliveryFee,
          paidAtLabel: '방금',
          // 체크아웃에서만 불린다. 예약구매 자동결제 경로는 아직 없다.
          origin: 'CHECKOUT',
        }
        setOrders((prev) => [...prev, order])
        return order
      },
      confirmOrder(orderId) {
        setOrders((prev) =>
          prev.map((o) =>
            o.id === orderId && (o.status === 'PAID' || o.status === 'TICKET_SENT')
              ? { ...o, status: 'CONFIRMED' }
              : o,
          ),
        )
      },
      // ESCROW-STATE-006. 프로토타입에는 시계가 없어 "정산 전 CONFIRMED" 판정을 할 수
      // 없으므로 PAID·TICKET_SENT만 받는다. 그 밖의 상태는 그대로 둔다.
      disputeOrder(orderId) {
        setOrders((prev) =>
          prev.map((o) =>
            o.id === orderId && (o.status === 'PAID' || o.status === 'TICKET_SENT')
              ? { ...o, status: 'DISPUTED' }
              : o,
          ),
        )
      },
      sendMessage(threadId, text) {
        const body = text.trim()
        if (!body) return
        const message: ChatMessage = {
          id: nextId('msg'),
          threadId,
          from: 'me',
          kind: 'text',
          text: body,
        }
        setMessages((prev) => [...prev, message])
      },
      createPriceOffer(threadId, pricePerTicket) {
        const thread = chatThreadFixtures.find((t) => t.id === threadId)
        if (!thread || !Number.isInteger(pricePerTicket) || pricePerTicket < 1) return undefined
        // 정가 상한은 화면이 아니라 여기가 지킨다 — 어느 호출자도 우회할 수 없어야 한다.
        const ticket = getTicket(thread.ticketId)
        if (!ticket || pricePerTicket > ticket.listPrice) return undefined
        const offer: PriceOffer = {
          id: nextId('OF'),
          threadId,
          ticketId: thread.ticketId,
          pricePerTicket,
          status: 'PENDING',
          reserveLabel: '수락 대기 중',
          reserveWindowLabel: '10분',
        }
        setOffers((prev) => [...prev, offer])
        setMessages((prev) => [
          ...prev,
          {
            id: nextId('msg'),
            threadId,
            from: 'me',
            kind: 'offer',
            text: '',
            offerId: offer.id,
          },
        ])
        return offer
      },
      acceptPriceOffer(offerId) {
        const offer = offers.find((o) => o.id === offerId)
        if (!offer || offer.status !== 'PENDING') return
        setOffers((prev) =>
          prev.map((o) =>
            o.id === offerId && o.status === 'PENDING'
              ? { ...o, status: 'ACCEPTED', reserveLabel: `${o.reserveWindowLabel}간 단독 예약` }
              : o,
          ),
        )
        setMessages((prev) => [
          ...prev,
          {
            id: nextId('msg'),
            threadId: offer.threadId,
            from: 'peer',
            kind: 'offerAccepted',
            text: '',
            offerId,
          },
        ])
      },
      toggleWishlist(ticketId) {
        setWishlist((prev) => {
          if (prev.some((w) => w.ticketId === ticketId)) {
            return prev.filter((w) => w.ticketId !== ticketId)
          }
          if (!getTicket(ticketId)) return prev
          const reverse = reverseListings.find((r) => r.ticketId === ticketId)
          return [
            ...prev,
            {
              id: nextId('wish'),
              ticketId,
              badge: reverse ? '실시간 인하 중' : '안전결제',
              ...(reverse ? { reverseListingId: reverse.id } : {}),
            },
          ]
        })
      },
      clearRecentlyViewed() {
        setRecentlyViewed([])
      },
      addSellerListing({ reverse, ...rest }) {
        const listing: SellerListing = { id: nextId('sl'), status: 'AVAILABLE', ...rest }
        if (reverse) {
          const reverseListing: ReverseListing = {
            id: nextId('rv'),
            ticketId: rest.ticketId,
            status: 'AVAILABLE',
            ...reverse,
          }
          listing.reverseListingId = reverseListing.id
          setReverseListings((prev) => [reverseListing, ...prev])
        }
        setSellerListings((prev) => [listing, ...prev])
        return listing
      },
      addTargetReservation(draft) {
        const reservation: TargetReservation = {
          id: nextId('target'),
          status: 'ACTIVE',
          maxTotal: draft.targetPrice + draft.deliveryFee + draft.platformFee,
          ...draft,
        }
        setTargetReservations((prev) => [reservation, ...prev])
        return reservation
      },
      cancelTargetReservation(id) {
        setTargetReservations((prev) =>
          prev.map((t) => (t.id === id && t.status === 'ACTIVE' ? { ...t, status: 'CANCELLED' } : t)),
        )
      },
      addAddress(draft) {
        const address: Address = { id: nextId('addr'), ...draft }
        setAddressList((prev) =>
          normalizeDefault([...prev, address], draft.isDefault ? address.id : undefined),
        )
        return address
      },
      updateAddress(id, patch) {
        setAddressList((prev) =>
          normalizeDefault(
            prev.map((a) => (a.id === id ? { ...a, ...patch } : a)),
            patch.isDefault ? id : undefined,
          ),
        )
      },
      removeAddress(id) {
        setAddressList((prev) => normalizeDefault(prev.filter((a) => a.id !== id)))
      },
      addPaymentMethod(draft) {
        const method: PaymentMethod = { id: nextId('pm'), ...draft }
        setMethods((prev) =>
          draft.primary
            ? [...prev.map((m) => ({ ...m, primary: false })), method]
            : [...prev, method],
        )
        return method
      },
      removePaymentMethod(id) {
        setMethods((prev) => {
          const next = prev.filter((m) => m.id !== id)
          // 주 결제 카드를 지우면 남은 첫 카드가 이어받는다 — 주 카드 없는 상태를 만들지 않는다.
          return next.length && !next.some((m) => m.primary)
            ? next.map((m, i) => ({ ...m, primary: i === 0 }))
            : next
        })
      },
    }
  }, [agents, orders, messages, offers, wishlist, recentlyViewed, sellerListings, reverseListings, targetReservations, addressList, methods])

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

export function useStore(): Store {
  const store = useContext(StoreContext)
  if (!store) throw new Error('useStore must be used inside StoreProvider')
  return store
}
