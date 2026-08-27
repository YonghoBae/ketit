import { createContext, useContext, useMemo, useState, type ReactNode } from 'react'
import {
  agentFromDraft,
  initialAgents,
  initialOrders,
  tickets as ticketFixtures,
  type Agent,
  type AgentDraft,
  type Order,
  type Ticket,
} from './mockData'

type Store = {
  tickets: Ticket[]
  agents: Agent[]
  orders: Order[]
  getTicket(id: string): Ticket | undefined
  getOrder(id: string): Order | undefined
  addAgent(draft: AgentDraft): Agent
  createOrder(ticketId: string): Order
  confirmOrder(orderId: string): void
}

const StoreContext = createContext<Store | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [agents, setAgents] = useState<Agent[]>(initialAgents)
  const [orders, setOrders] = useState<Order[]>(initialOrders)

  const value = useMemo<Store>(() => {
    const getTicket = (id: string) => ticketFixtures.find((t) => t.id === id)

    return {
      tickets: ticketFixtures,
      agents,
      orders,
      getTicket,
      getOrder: (id) => orders.find((o) => o.id === id),
      addAgent(draft) {
        const agent = agentFromDraft(draft, agents.length + 1)
        setAgents((prev) => [agent, ...prev])
        return agent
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
          deliveryFee: 0,
          listPrice: ticket.listPrice,
          fee: 0,
          paidAtLabel: '방금',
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
    }
  }, [agents, orders])

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

export function useStore(): Store {
  const store = useContext(StoreContext)
  if (!store) throw new Error('useStore must be used inside StoreProvider')
  return store
}
