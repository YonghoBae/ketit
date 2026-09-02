import type { AgentDraft } from './mockData'
import { describe, expect, it } from 'vitest'
import {
  agentFromDraft,
  discountPct,
  escrowSteps,
  initialAgents,
  initialOrders,
  searchTickets,
  sessionShowtime,
  sellersByTicket,
  sessionBoards,
  tickets,
  transferEvents,
  addresses,
  agentChatScript,
  agentMatches,
  chatMessages,
  chatThreads,
  disputeReasons,
  faqEntries,
  notificationSettings,
  paymentMethods,
  priceOffers,
  recentlyViewed,
  reverseListings,
  reviews,
  searchFilterChips,
  searchResults,
  sellerListings,
  targetReservations,
  wishlist,
} from './mockData'

describe('fixtures', () => {
  it('provides five tickets with unique ids', () => {
    expect(tickets).toHaveLength(5)
    expect(new Set(tickets.map((t) => t.id)).size).toBe(5)
  })

  it('prices every ticket at or below the official list price', () => {
    for (const t of tickets) {
      expect(t.price).toBeLessThanOrEqual(t.listPrice)
    }
  })

  it('seeds two agents and one PAID order', () => {
    expect(initialAgents).toHaveLength(2)
    expect(initialOrders).toHaveLength(1)
    expect(initialOrders[0].status).toBe('PAID')
  })

  it('points every seeded order at a real ticket', () => {
    for (const o of initialOrders) {
      expect(tickets.some((t) => t.id === o.ticketId)).toBe(true)
    }
  })
})

describe('searchTickets', () => {
  it('returns everything for an empty query', () => {
    expect(searchTickets(tickets, '')).toHaveLength(5)
  })

  it('matches on title regardless of case and surrounding spaces', () => {
    expect(searchTickets(tickets, '  지킬  ').map((t) => t.id)).toEqual(['jekyll'])
    expect(searchTickets(tickets, 'day6')).toHaveLength(1)
    expect(searchTickets(tickets, 'DAY6')).toHaveLength(1)
  })

  it('returns nothing when no title matches', () => {
    expect(searchTickets(tickets, '존재하지않는공연')).toHaveLength(0)
  })
})

describe('agentFromDraft', () => {
  it('builds an ACTIVE agent with a summary of the conditions', () => {
    const agent = agentFromDraft(
      {
        title: '지킬앤하이드',
        sessions: ['8/25(월) 19:30', '8/27(수) 19:30'],
        quantityLabel: '2매',
        seatType: '지정석 (RESERVED)',
        seatGrade: 'VIP석 / R석',
        requireAdjacent: true,
        maxPrice: 150000,
        trustScore: '4.0점 이상',
        expiry: '회차 시작 3시간 전 자동 종료',
        payMode: 'AUTO_PAY',
      },
      3,
    )

    expect(agent.id).toBe('agent-3')
    expect(agent.status).toBe('ACTIVE')
    expect(agent.maxPrice).toBe(150000)
    // 새로 만든 카드도 시드 카드(`initialAgents[0]`)와 같은 형식이다.
    expect(agent.conditionSummary).toBe('VIP/R석 · 2매 연석 · 150,000원 이하')
    expect(agent.conditionSummary).toBe(initialAgents[0].conditionSummary)
    // 복원된 조건이 저장된 예약구매까지 실제로 실린다.
    expect(agent.sessionLabel).toBe('8/25, 8/27')
    expect(agent.sessionLabel).toBe(initialAgents[0].sessionLabel)
    expect(agent.seatTypeLabel).toBe('지정석 (RESERVED) · 연석 보증')
    expect(agent.trustScore).toBe('4.0점 이상')
    expect(agent.expiry).toBe('회차 시작 3시간 전 자동 종료')
  })

  it('uses the matching fixture poster, falling back when the title is unknown', () => {
    const draft = {
      title: 'DAY6 2026 WORLD TOUR',
      sessions: [],
      quantityLabel: '1매',
      seatType: '스탠딩 (STANDING)',
      seatGrade: '스탠딩',
      requireAdjacent: false,
      maxPrice: 130000,
      trustScore: '무관',
      expiry: '회차 당일 자동 종료',
      payMode: 'NOTIFY_ONLY',
    } satisfies AgentDraft

    expect(agentFromDraft(draft, 1).poster).toBe('/assets/poster-day6.svg')
    expect(agentFromDraft({ ...draft, title: '알 수 없는 공연' }, 2).poster).toBe(
      '/assets/poster-jekyll.svg',
    )
  })

  it('falls back to 전체 회차 and drops 연석 보증 when the draft asks for neither', () => {
    const agent = agentFromDraft(
      {
        title: 'DAY6 2026 WORLD TOUR',
        sessions: [],
        quantityLabel: '1매',
        seatType: '스탠딩 (STANDING)',
        seatGrade: '스탠딩',
        requireAdjacent: false,
        maxPrice: 130000,
        trustScore: '무관',
        expiry: '회차 당일 자동 종료',
        payMode: 'NOTIFY_ONLY',
      },
      4,
    )
    expect(agent.sessionLabel).toBe('전체 회차')
    expect(agent.seatTypeLabel).toBe('스탠딩 (STANDING)')
  })
})

describe('phase 2 fixtures', () => {
  it('gives every ticket a session board, a seller and delivery options', () => {
    for (const t of tickets) {
      expect(sessionBoards[t.id].sessions.length).toBeGreaterThan(0)
      expect(sellersByTicket[t.id].name).toBeTruthy()
      expect(t.deliveryOptions.length).toBeGreaterThan(0)
    }
  })

  it('ports the jekyll round picker verbatim, sold-out round included', () => {
    const board = sessionBoards.jekyll
    expect(board.note).toBe('8월 · 매물 14건')
    expect(board.sessions.map((s) => s.dayLabel)).toEqual([
      '8/24 일',
      '8/25 월',
      '8/27 수',
      '8/28 목',
      '8/29 금',
    ])
    expect(board.sessions.filter((s) => s.soldOut).map((s) => s.lowestLabel)).toEqual(['매물 없음'])
  })

  it('builds the transfer timeline from the order, with the last two steps pending', () => {
    const events = transferEvents(initialOrders[0])
    expect(events.map((e) => e.done)).toEqual([true, true, false, false])
    expect(events[0].description).toBe('현대카드 •••• 4921 · 148,000원')
  })

  it('never marks 양도 대기 done when a PAID order is confirmed without TICKET_SENT', () => {
    // ESCROW-STATE-001/002: 구매확정은 판매자 전달을 사후에 사실로 만들지 않는다.
    const events = transferEvents({ ...initialOrders[0], status: 'CONFIRMED' })
    const waiting = events.find((e) => e.id === 'waiting')!
    expect(waiting.done).toBe(false)
    expect(waiting.skipped).toBe(true)
    expect(waiting.timeLabel).toBe('해당 없음')
    expect(waiting.description).not.toMatch(/알려드릴게요/)
    expect(events.find((e) => e.id === 'confirmed')!.done).toBe(true)
  })

  it('marks 양도 대기 done only from TICKET_SENT', () => {
    const events = transferEvents({ ...initialOrders[0], status: 'TICKET_SENT' })
    const waiting = events.find((e) => e.id === 'waiting')!
    expect(waiting.done).toBe(true)
    expect(waiting.timeLabel).toBe('완료')
    expect(events.find((e) => e.id === 'confirmed')!.done).toBe(false)
  })

  it('never labels a done transfer step 대기', () => {
    for (const status of ['PAID', 'TICKET_SENT', 'CONFIRMED'] as const) {
      for (const event of transferEvents({ ...initialOrders[0], status })) {
        expect(event.done && event.timeLabel === '대기').toBe(false)
        expect(event.done && event.skipped).toBe(false)
      }
    }
  })

  it('tells the same story in both timelines at every status the prototype reaches', () => {
    for (const status of ['PAID', 'TICKET_SENT', 'CONFIRMED'] as const) {
      const order = { ...initialOrders[0], status }
      const transfer = transferEvents(order).find((e) => e.id === 'waiting')!
      const escrow = escrowSteps(order)[1]
      expect(escrow.done).toBe(transfer.done)
      expect(escrow.skipped).toBe(transfer.skipped)
      // 에스크로 보관은 결제 후 활성, 구매확정에서 해제된다 — 2단계보다 앞서지 않는다.
      const hold = escrowSteps(order)[2]
      expect(hold.done).toBe(status === 'CONFIRMED')
      expect(hold.state).toBe(status === 'CONFIRMED' ? '보관 해제' : '보관 중')
      expect(escrowSteps(order)[3].done).toBe(status === 'CONFIRMED')
    }
  })

  it('derives the discount from 정가 and 판매가 so the two can never drift', () => {
    const jekyll = tickets.find((t) => t.id === 'jekyll')!
    expect(discountPct(jekyll.listPrice, jekyll.price)).toBe(7.5)
    for (const t of tickets) {
      expect(discountPct(t.listPrice, t.price)).toBeGreaterThan(0)
    }
  })

  it('formats a round the way the original showtime does', () => {
    const [, own, other] = sessionBoards.jekyll.sessions
    expect(sessionShowtime(own)).toBe('8/25(월) 19:30')
    expect(own.dday).toBe('D-1')
    expect(sessionShowtime(other)).toBe('8/27(수) 19:30')
    expect(other.dday).toBe('D-3')
  })

  it('gives every ticket a 러닝타임 and 관람등급, jekyll straight from the original', () => {
    for (const t of tickets) {
      expect(t.runtime).toMatch(/분/)
      expect(t.ageRating).toBeTruthy()
    }
    const jekyll = tickets.find((t) => t.id === 'jekyll')!
    expect(jekyll.runtime).toBe('160분 (인터미션 20분)')
    expect(jekyll.ageRating).toBe('만 8세 이상')
  })
})

/* ── Phase 0b fixtures ─────────────────────────────────────────────────── */

const ticketIds = new Set(tickets.map((t) => t.id))
const sessionIds = new Set(Object.values(sessionBoards).flatMap((b) => b.sessions.map((s) => s.id)))
const threadIds = new Set(chatThreads.map((t) => t.id))
const offerIds = new Set(priceOffers.map((o) => o.id))
const reverseIds = new Set(reverseListings.map((r) => r.id))
const agentIds = new Set(initialAgents.map((a) => a.id))

const collections: Record<string, { id: string }[]> = {
  chatThreads,
  chatMessages,
  priceOffers,
  agentChatScript,
  wishlist,
  recentlyViewed,
  reviews,
  addresses,
  paymentMethods,
  notificationSettings,
  faqEntries,
  reverseListings,
  sellerListings,
  targetReservations,
  disputeReasons,
  searchFilterChips,
  searchResults,
  agentMatches,
}

describe('phase 0b collections', () => {
  it.each(Object.keys(collections))('%s is non-empty with unique ids', (name) => {
    const rows = collections[name]
    expect(rows.length).toBeGreaterThan(0)
    expect(new Set(rows.map((r) => r.id)).size).toBe(rows.length)
  })
})

describe('phase 0b referential integrity', () => {
  it('points every chat thread at a real ticket', () => {
    for (const t of chatThreads) expect(ticketIds.has(t.ticketId)).toBe(true)
  })

  it('points every message at a real thread, and offer messages at a real offer', () => {
    for (const m of chatMessages) {
      expect(threadIds.has(m.threadId)).toBe(true)
      if (m.kind === 'text') expect(m.offerId).toBeUndefined()
      else expect(offerIds.has(m.offerId as string)).toBe(true)
    }
  })

  it('points every price offer at a real thread whose ticket it shares', () => {
    for (const o of priceOffers) {
      const thread = chatThreads.find((t) => t.id === o.threadId)
      expect(thread?.ticketId).toBe(o.ticketId)
    }
  })

  it('offers at or below the ticket list price', () => {
    for (const o of priceOffers) {
      const ticket = tickets.find((t) => t.id === o.ticketId)!
      expect(o.pricePerTicket).toBeLessThanOrEqual(ticket.listPrice)
    }
  })

  it('points wishlist and recently-viewed rows at real tickets and reverse listings', () => {
    for (const row of [...wishlist, ...recentlyViewed]) {
      expect(ticketIds.has(row.ticketId)).toBe(true)
      if (row.reverseListingId) expect(reverseIds.has(row.reverseListingId)).toBe(true)
    }
  })

  it('leaves some recently-viewed rows unwished so both heart states are visible', () => {
    const wished = new Set(wishlist.map((w) => w.ticketId))
    const saved = recentlyViewed.filter((r) => wished.has(r.ticketId))
    expect(saved.length).toBeGreaterThan(0)
    expect(saved.length).toBeLessThan(recentlyViewed.length)
  })

  it('names a real performance in every review', () => {
    for (const r of reviews) expect(tickets.some((t) => t.title === r.performance)).toBe(true)
  })

  it('points every reverse listing at a real ticket and session', () => {
    for (const r of reverseListings) {
      expect(ticketIds.has(r.ticketId)).toBe(true)
      expect(sessionIds.has(r.sessionId)).toBe(true)
    }
  })

  it('points every seller listing at a real ticket, and dutch ones at a reverse listing', () => {
    for (const l of sellerListings) {
      expect(ticketIds.has(l.ticketId)).toBe(true)
      if (l.kind === 'DUTCH') expect(reverseIds.has(l.reverseListingId as string)).toBe(true)
      else expect(l.reverseListingId).toBeUndefined()
    }
  })

  it('points every target reservation at a real reverse listing', () => {
    for (const t of targetReservations) expect(reverseIds.has(t.reverseListingId)).toBe(true)
  })

  it('points every agent match at a real agent, ticket and session', () => {
    for (const m of agentMatches) {
      expect(agentIds.has(m.agentId)).toBe(true)
      expect(ticketIds.has(m.ticketId)).toBe(true)
      expect(sessionIds.has(m.sessionId)).toBe(true)
    }
  })

  it('points every search result at a real ticket, session and dutch listing', () => {
    for (const r of searchResults) {
      expect(ticketIds.has(r.ticketId)).toBe(true)
      expect(sessionIds.has(r.sessionId)).toBe(true)
      // 회차는 그 공연 자신의 회차판에 있어야 한다.
      expect(sessionBoards[r.ticketId].sessions.some((s) => s.id === r.sessionId)).toBe(true)
      if (r.dutch) {
        const listing = reverseListings.find((l) => l.id === r.reverseListingId)!
        expect(listing.ticketId).toBe(r.ticketId)
        expect(listing.sessionId).toBe(r.sessionId)
        expect(listing.currentPrice).toBe(r.price)
      } else {
        expect(r.reverseListingId).toBeUndefined()
      }
    }
  })

  it('points the 회차 chip at a real session that some result sits on', () => {
    const chip = searchFilterChips.find((c) => c.id === 'session')!
    expect(sessionIds.has(chip.sessionId as string)).toBe(true)
    expect(searchResults.some((r) => r.sessionId === chip.sessionId)).toBe(true)
    // 걸러낼 것이 없으면 칩은 필터가 아니라 장식이다.
    expect(searchResults.some((r) => r.sessionId !== chip.sessionId)).toBe(true)
  })

  it('prices every normal seller listing at or below the face value, dutch ones not at all', () => {
    for (const l of sellerListings) {
      const ticket = tickets.find((t) => t.id === l.ticketId)!
      if (l.kind === 'NORMAL') {
        expect(l.pricePerTicket).toBeLessThanOrEqual(ticket.listPrice)
        expect(l.pricePerTicket).toBeGreaterThan(0)
      } else {
        expect(l.pricePerTicket).toBeUndefined()
      }
    }
  })
})

describe('phase 0b money and masking', () => {
  it('keeps dutch prices between the floor and the start price', () => {
    for (const r of reverseListings) {
      expect(r.floorPrice).toBeLessThanOrEqual(r.nextPrice)
      expect(r.nextPrice).toBeLessThan(r.currentPrice)
      expect(r.currentPrice).toBeLessThanOrEqual(r.startPrice)
      expect(r.currentPrice - r.nextPrice).toBe(r.stepAmount)
      const ticket = tickets.find((t) => t.id === r.ticketId)!
      expect(r.startPrice).toBeLessThanOrEqual(ticket.listPrice)
    }
  })

  it('totals every target reservation as target + delivery + platform fee', () => {
    for (const t of targetReservations) {
      expect(t.maxTotal).toBe(t.targetPrice + t.deliveryFee + t.platformFee)
      const listing = reverseListings.find((r) => r.id === t.reverseListingId)!
      const ticket = tickets.find((x) => x.id === listing.ticketId)!
      expect(t.deliveryFee).toBe(ticket.deliveryFee)
    }
  })

  it('keeps GETIT PAY as the brand of the second card, not its edition', () => {
    const getitPay = paymentMethods.find((m) => m.id === 'pm-shinhan')!
    expect(getitPay.brand).toBe('GETIT PAY')
    expect(getitPay.editionLabel).toBe('Shinhan Card')
  })

  it('reuses the order fixture card string and never stores a full PAN or CVC', () => {
    expect(paymentMethods[0].label).toBe(initialOrders[0].method)
    for (const m of paymentMethods) {
      expect(m.maskedNumber).toMatch(/^•••• •••• •••• \d{4}$/)
      expect(Object.values(m).join(' ')).not.toMatch(/\d{7,}/)
    }
  })

  it('prices search results at or below the ticket list price', () => {
    for (const r of searchResults) {
      const ticket = tickets.find((t) => t.id === r.ticketId)!
      expect(r.price).toBeLessThanOrEqual(ticket.listPrice)
    }
  })

  it('matches every agent under its own max price', () => {
    for (const m of agentMatches) {
      const agent = initialAgents.find((a) => a.id === m.agentId)!
      expect(m.pricePerTicket).toBeLessThanOrEqual(agent.maxPrice)
    }
  })
})
