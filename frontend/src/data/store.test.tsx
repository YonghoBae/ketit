import { act, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it } from 'vitest'
import { StoreProvider, useStore } from './store'

const wrapper = ({ children }: { children: ReactNode }) => (
  <StoreProvider>{children}</StoreProvider>
)

describe('useStore', () => {
  it('starts from the fixtures', () => {
    const { result } = renderHook(() => useStore(), { wrapper })
    expect(result.current.tickets).toHaveLength(5)
    expect(result.current.agents).toHaveLength(2)
    expect(result.current.orders).toHaveLength(1)
  })

  it('adds an agent from a draft', () => {
    const { result } = renderHook(() => useStore(), { wrapper })
    act(() => {
      result.current.addAgent({
        title: '뮤지컬 데스노트',
        sessions: ['8/25(화) 19:30'],
        quantityLabel: '2매',
        seatType: '지정석',
        seatGrade: 'VIP석 / R석',
        requireAdjacent: true,
        maxPrice: 165000,
        reviewScore: '4.0점 이상',
        expiry: '회차 시작 3시간 전 자동 종료',
        payMode: 'AUTO_PAY',
      })
    })
    expect(result.current.agents).toHaveLength(3)
    const agent = result.current.agents[0]
    expect(agent.title).toBe('뮤지컬 데스노트')
    expect(agent.status).toBe('ACTIVE')
    // 카드에는 더 이상 그리지 않지만 복원한 조건은 그대로 저장된다.
    expect(agent.seatTypeLabel).toBe('지정석 · 연석 보증')
    expect(agent.reviewScore).toBe('4.0점 이상')
    expect(agent.expiry).toBe('회차 시작 3시간 전 자동 종료')
    // 카드 표기는 시드 카드와 같은 짧은 형식이다.
    expect(agent.sessionLabel).toBe('8/25')
    expect(agent.conditionSummary).toBe('VIP/R석 · 2매 연석 · 165,000원 이하')
  })

  it('pauses an ACTIVE agent and leaves a PAUSED one untouched', () => {
    const { result } = renderHook(() => useStore(), { wrapper })
    const status = (id: string) => result.current.agents.find((a) => a.id === id)!.status
    expect(status('agent-2')).toBe('ACTIVE')
    act(() => {
      result.current.pauseAgent('agent-2')
    })
    expect(status('agent-2')).toBe('PAUSED')
    // 이미 멈춘 자동구매도, 없는 id도 무변경 — `confirmOrder`와 같은 가드다.
    act(() => {
      result.current.pauseAgent('agent-1')
      result.current.pauseAgent('nope')
    })
    expect(status('agent-1')).toBe('PAUSED')
    expect(result.current.agents).toHaveLength(2)
  })

  it('creates a PAID order priced from the ticket', () => {
    const { result } = renderHook(() => useStore(), { wrapper })
    let id = ''
    act(() => {
      id = result.current.createOrder('day6').id
    })
    const order = result.current.getOrder(id)!
    expect(order.status).toBe('PAID')
    expect(order.amount).toBe(121000)
    expect(order.deliveryFee).toBe(0)
  })

  it('snapshots the 3,000원 shipping fee for a 실물배송 ticket', () => {
    const { result } = renderHook(() => useStore(), { wrapper })
    let id = ''
    act(() => {
      id = result.current.createOrder('iu').id
    })
    expect(result.current.getOrder(id)!.deliveryFee).toBe(3000)
  })

  it('refuses to confirm before ticket delivery is recorded', () => {
    const { result } = renderHook(() => useStore(), { wrapper })
    act(() => {
      result.current.confirmOrder('order-1')
    })
    expect(result.current.getOrder('order-1')!.status).toBe('PAID')
  })

  it('confirms a TICKET_SENT order and leaves it unchanged on retry', () => {
    const { result } = renderHook(() => useStore(), { wrapper })
    act(() => {
      result.current.markTicketSent('order-1')
      result.current.confirmOrder('order-1')
    })
    act(() => {
      result.current.confirmOrder('order-1')
    })
    expect(result.current.getOrder('order-1')!.status).toBe('CONFIRMED')
    expect(result.current.orders).toHaveLength(1)
  })
})

describe('useStore — 분쟁 (ESCROW-STATE-006)', () => {
  it('moves a PAID order to DISPUTED', () => {
    const { result } = renderHook(() => useStore(), { wrapper })
    act(() => {
      result.current.disputeOrder('order-1')
    })
    expect(result.current.getOrder('order-1')!.status).toBe('DISPUTED')
  })

  it('allows a dispute after purchase confirmation while settlement is pending', () => {
    const { result } = renderHook(() => useStore(), { wrapper })
    act(() => {
      result.current.markTicketSent('order-1')
      result.current.confirmOrder('order-1')
    })
    act(() => {
      result.current.disputeOrder('order-1')
    })
    expect(result.current.getOrder('order-1')!.status).toBe('DISPUTED')
  })

  it('refuses to confirm a DISPUTED order', () => {
    const { result } = renderHook(() => useStore(), { wrapper })
    act(() => {
      result.current.disputeOrder('order-1')
    })
    act(() => {
      result.current.confirmOrder('order-1')
    })
    expect(result.current.getOrder('order-1')!.status).toBe('DISPUTED')
  })
})

describe('useStore — 채팅', () => {
  it('appends my message to the thread', () => {
    const { result } = renderHook(() => useStore(), { wrapper })
    const before = result.current.chatMessages.length
    act(() => {
      result.current.sendMessage('thread-jekyll', '내일 오전에 연락드릴게요.')
    })
    expect(result.current.chatMessages).toHaveLength(before + 1)
    const last = result.current.chatMessages.at(-1)!
    expect(last).toMatchObject({ threadId: 'thread-jekyll', from: 'me', kind: 'text' })
  })

  it('ignores an empty message', () => {
    const { result } = renderHook(() => useStore(), { wrapper })
    const before = result.current.chatMessages.length
    act(() => {
      result.current.sendMessage('thread-jekyll', '   ')
    })
    expect(result.current.chatMessages).toHaveLength(before)
  })

  it('creates a PENDING offer with an offer bubble', () => {
    const { result } = renderHook(() => useStore(), { wrapper })
    let id = ''
    act(() => {
      id = result.current.createPriceOffer('thread-jekyll', 135000)!.id
    })
    const offer = result.current.priceOffers.find((o) => o.id === id)!
    expect(offer.status).toBe('PENDING')
    expect(offer.ticketId).toBe('jekyll')
    expect(offer.pricePerTicket).toBe(135000)
    expect(result.current.chatMessages.at(-1)).toMatchObject({ kind: 'offer', offerId: id })
  })

  it('refuses an offer on an unknown thread or a non-positive price', () => {
    const { result } = renderHook(() => useStore(), { wrapper })
    const before = result.current.priceOffers.length
    act(() => {
      expect(result.current.createPriceOffer('thread-none', 1000)).toBeUndefined()
      expect(result.current.createPriceOffer('thread-jekyll', 0)).toBeUndefined()
    })
    expect(result.current.priceOffers).toHaveLength(before)
  })

  it('refuses an offer above the ticket list price and leaves state untouched', () => {
    const { result } = renderHook(() => useStore(), { wrapper })
    const before = result.current.priceOffers.length
    const messages = result.current.chatMessages.length
    act(() => {
      // jekyll 정가 160,000원 — 화면이 아니라 store가 막는다.
      expect(result.current.createPriceOffer('thread-jekyll', 160001)).toBeUndefined()
    })
    expect(result.current.priceOffers).toHaveLength(before)
    expect(result.current.chatMessages).toHaveLength(messages)
    act(() => {
      expect(result.current.createPriceOffer('thread-jekyll', 160000)).toBeDefined()
    })
  })

  it('gives two offers made in one handler distinct ids', () => {
    const { result } = renderHook(() => useStore(), { wrapper })
    let a = ''
    let b = ''
    act(() => {
      a = result.current.createPriceOffer('thread-jekyll', 130000)!.id
      b = result.current.createPriceOffer('thread-jekyll', 131000)!.id
    })
    expect(a).not.toBe(b)
    expect(result.current.priceOffers.filter((o) => o.id === a || o.id === b)).toHaveLength(2)
  })

  it('accepts a PENDING offer', () => {
    const { result } = renderHook(() => useStore(), { wrapper })
    act(() => {
      result.current.acceptPriceOffer('OF-84771')
    })
    const accepted = result.current.priceOffers.find((o) => o.id === 'OF-84771')!
    expect(accepted.status).toBe('ACCEPTED')
    // 수락 라벨은 '수락 대기 중'으로 남지 않는다.
    expect(accepted.reserveLabel).toBe('10분간 단독 예약')
    expect(result.current.chatMessages.at(-1)).toMatchObject({
      kind: 'offerAccepted',
      offerId: 'OF-84771',
    })
  })

  it('leaves a non-PENDING offer untouched', () => {
    const { result } = renderHook(() => useStore(), { wrapper })
    const before = result.current.chatMessages.length
    act(() => {
      result.current.acceptPriceOffer('OF-84512') // EXPIRED
      result.current.acceptPriceOffer('OF-84920') // ACCEPTED
    })
    expect(result.current.priceOffers.find((o) => o.id === 'OF-84512')!.status).toBe('EXPIRED')
    expect(result.current.priceOffers.find((o) => o.id === 'OF-84920')!.status).toBe('ACCEPTED')
    expect(result.current.chatMessages).toHaveLength(before)
  })
})

describe('useStore — MY', () => {
  it('toggles a ticket out of and back into the wishlist', () => {
    const { result } = renderHook(() => useStore(), { wrapper })
    act(() => {
      result.current.toggleWishlist('jekyll')
    })
    expect(result.current.wishlist.some((w) => w.ticketId === 'jekyll')).toBe(false)
    act(() => {
      result.current.toggleWishlist('jekyll')
    })
    expect(result.current.wishlist.some((w) => w.ticketId === 'jekyll')).toBe(true)
  })

  it('links a dutch ticket added to the wishlist to its reverse listing', () => {
    const { result } = renderHook(() => useStore(), { wrapper })
    act(() => {
      result.current.toggleWishlist('laughs')
    })
    act(() => {
      result.current.toggleWishlist('laughs')
    })
    expect(result.current.wishlist.at(-1)).toMatchObject({
      ticketId: 'laughs',
      reverseListingId: 'rv-laughs',
    })
  })

  it('ignores an unknown ticket', () => {
    const { result } = renderHook(() => useStore(), { wrapper })
    const before = result.current.wishlist.length
    act(() => {
      result.current.toggleWishlist('nope')
    })
    expect(result.current.wishlist).toHaveLength(before)
  })

  it('clears recently viewed', () => {
    const { result } = renderHook(() => useStore(), { wrapper })
    expect(result.current.recentlyViewed.length).toBeGreaterThan(0)
    act(() => {
      result.current.clearRecentlyViewed()
    })
    expect(result.current.recentlyViewed).toHaveLength(0)
  })

  it('removes one recently viewed entry', () => {
    const { result } = renderHook(() => useStore(), { wrapper })
    const [first, ...rest] = result.current.recentlyViewed
    act(() => {
      result.current.removeRecentlyViewed(first.id)
    })
    expect(result.current.recentlyViewed).toEqual(rest)
  })
})

describe('useStore — 판매·자동인하', () => {
  it('adds an AVAILABLE normal listing', () => {
    const { result } = renderHook(() => useStore(), { wrapper })
    let id = ''
    act(() => {
      id = result.current.addSellerListing({
        ticketId: 'jekyll',
        kind: 'NORMAL',
        badge: '판매 중',
        subLabel: '9/2(수) 19:30 · D-6',
        pricePerTicket: 150000,
        seatDetail: 'R석 1층 B구역 2열 14번, 15번',
      }).id
    })
    const listing = result.current.sellerListings.find((l) => l.id === id)!
    expect(listing.status).toBe('AVAILABLE')
    expect(listing.reverseListingId).toBeUndefined()
    expect(listing.pricePerTicket).toBe(150000)
    expect(listing.seatDetail).toBe('R석 1층 B구역 2열 14번, 15번')
  })

  it('adds a dutch listing together with its reverse listing', () => {
    const { result } = renderHook(() => useStore(), { wrapper })
    const before = result.current.reverseListings.length
    let reverseId: string | undefined
    act(() => {
      reverseId = result.current.addSellerListing({
        ticketId: 'jekyll',
        kind: 'DUTCH',
        badge: '자동인하 중',
        subLabel: '공연까지 6일',
        reverse: {
          sessionId: 'jekyll-0902',
          startPrice: 190000,
          currentPrice: 190000,
          nextPrice: 186000,
          floorPrice: 140000,
          stepAmount: 4000,
          stepIntervalLabel: '1시간',
          nextDropLabel: '01:00:00',
          endLabel: '공연 시작 시각',
        },
      }).reverseListingId
    })
    expect(result.current.reverseListings).toHaveLength(before + 1)
    const reverse = result.current.reverseListings.find((r) => r.id === reverseId)!
    expect(reverse.status).toBe('AVAILABLE')
    expect(reverse.ticketId).toBe('jekyll')
  })

  it('adds a target reservation with the total computed in the store', () => {
    const { result } = renderHook(() => useStore(), { wrapper })
    let id = ''
    act(() => {
      id = result.current.addTargetReservation({
        reverseListingId: 'rv-deathnote',
        targetPrice: 150000,
        payMode: 'AUTO_PAY',
        quantityLabel: '1매',
        deliveryFee: 3000,
        platformFee: 0,
        methodLabel: '현대카드 •••• 4921',
        checklist: [],
      }).id
    })
    const reservation = result.current.targetReservations.find((t) => t.id === id)!
    expect(reservation.status).toBe('ACTIVE')
    expect(reservation.maxTotal).toBe(153000)
  })

  it('cancels an ACTIVE reservation and leaves a cancelled one untouched', () => {
    const { result } = renderHook(() => useStore(), { wrapper })
    act(() => {
      result.current.cancelTargetReservation('target-1')
    })
    expect(result.current.targetReservations.find((t) => t.id === 'target-1')!.status).toBe(
      'CANCELLED',
    )
    act(() => {
      result.current.cancelTargetReservation('target-1')
    })
    expect(result.current.targetReservations.find((t) => t.id === 'target-1')!.status).toBe(
      'CANCELLED',
    )
  })
})
