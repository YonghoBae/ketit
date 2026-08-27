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
        sessions: ['8/25(월) 19:30'],
        quantityLabel: '2매',
        seatType: '지정석 (RESERVED)',
        seatGrade: 'VIP석 / R석',
        requireAdjacent: true,
        maxPrice: 165000,
        trustScore: '4.0점 이상',
        expiry: '회차 시작 3시간 전 자동 종료',
        payMode: 'AUTO_PAY',
      })
    })
    expect(result.current.agents).toHaveLength(3)
    const agent = result.current.agents[0]
    expect(agent.title).toBe('뮤지컬 데스노트')
    expect(agent.status).toBe('ACTIVE')
    // 카드에는 더 이상 그리지 않지만 복원한 조건은 그대로 저장된다.
    expect(agent.seatTypeLabel).toBe('지정석 (RESERVED) · 연석 보증')
    expect(agent.trustScore).toBe('4.0점 이상')
    expect(agent.expiry).toBe('회차 시작 3시간 전 자동 종료')
    // 카드 표기는 시드 카드와 같은 짧은 형식이다.
    expect(agent.sessionLabel).toBe('8/25')
    expect(agent.conditionSummary).toBe('VIP/R석 · 2매 연석 · 165,000원 이하')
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

  it('confirms a PAID order', () => {
    const { result } = renderHook(() => useStore(), { wrapper })
    act(() => {
      result.current.confirmOrder('order-1')
    })
    expect(result.current.getOrder('order-1')!.status).toBe('CONFIRMED')
  })

  it('leaves an already CONFIRMED order untouched', () => {
    const { result } = renderHook(() => useStore(), { wrapper })
    act(() => {
      result.current.confirmOrder('order-1')
    })
    act(() => {
      result.current.confirmOrder('order-1')
    })
    expect(result.current.getOrder('order-1')!.status).toBe('CONFIRMED')
    expect(result.current.orders).toHaveLength(1)
  })
})
