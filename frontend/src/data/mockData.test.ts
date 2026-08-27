import type { AgentDraft } from './mockData'
import { describe, expect, it } from 'vitest'
import {
  agentFromDraft,
  initialAgents,
  initialOrders,
  searchTickets,
  sellersByTicket,
  sessionBoards,
  tickets,
  transferEvents,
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
    expect(agent.conditionSummary).toBe('VIP석 / R석 · 2매 · 150,000원 이하')
    // 복원된 조건이 저장된 예약구매까지 실제로 실린다.
    expect(agent.sessionLabel).toBe('8/25(월) 19:30, 8/27(수) 19:30')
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

  it('completes the transfer timeline once the order is CONFIRMED', () => {
    const events = transferEvents({ ...initialOrders[0], status: 'CONFIRMED' })
    expect(events.every((e) => e.done)).toBe(true)
  })

  it('never labels a done transfer step 대기', () => {
    for (const status of ['PAID', 'CONFIRMED'] as const) {
      for (const event of transferEvents({ ...initialOrders[0], status })) {
        expect(event.done && event.timeLabel === '대기').toBe(false)
      }
    }
    const waiting = transferEvents({ ...initialOrders[0], status: 'CONFIRMED' }).find(
      (e) => e.id === 'waiting',
    )!
    expect(waiting.timeLabel).toBe('완료')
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
