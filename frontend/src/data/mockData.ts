export type OrderStatus =
  | 'PAID'
  | 'TICKET_SENT'
  | 'CONFIRMED'
  | 'DISPUTED'
  | 'REFUND_PENDING'
  | 'CANCELLED'
  | 'REFUNDED'

export type PayMode = 'AUTO_PAY' | 'NOTIFY_ONLY'

export type Ticket = {
  id: string
  title: string
  category: '콘서트' | '뮤지컬'
  venue: string
  dateLabel: string
  dday: string
  seatGrade: string
  seatDetail: string
  quantityLabel: string
  price: number
  listPrice: number
  discountPct: number
  delivery: string
  deliveryFee: number
  poster: string
  casting: string
  urgent: boolean
  dutch: boolean
}

export type Agent = {
  id: string
  title: string
  poster: string
  conditionSummary: string
  maxPrice: number
  payMode: PayMode
  status: 'ACTIVE' | 'PAUSED'
  lastSeen: string
}

export type Order = {
  id: string
  ticketId: string
  status: OrderStatus
  method: string
  amount: number
  deliveryFee: number
  paidAtLabel: string
}

export type UrgentItem = {
  id: string
  label: string
  value: string
  title: string
  price: number
  poster: string
  deadline: boolean
}

export type AgentDraft = {
  title: string
  quantityLabel: string
  seatGrade: string
  maxPrice: number
  payMode: PayMode
}

export const won = (value: number) => `${value.toLocaleString('ko-KR')}원`

export const tickets: Ticket[] = [
  {
    id: 'jekyll',
    title: '뮤지컬 지킬앤하이드',
    category: '뮤지컬',
    venue: '샤롯데씨어터',
    dateLabel: '8/25(월) 19:30',
    dday: 'D-1',
    seatGrade: 'R석',
    seatDetail: '2층 3열',
    quantityLabel: '2매 연석',
    price: 148000,
    listPrice: 160000,
    discountPct: 8,
    delivery: '모바일 · 공식양도',
    deliveryFee: 0,
    poster: '/assets/poster-jekyll.svg',
    casting: '지킬/하이드 홍광호 · 루시 선민 · 엠마 윤공주',
    urgent: true,
    dutch: false,
  },
  {
    id: 'laughs',
    title: '뮤지컬 웃는 남자',
    category: '뮤지컬',
    venue: '세종문화회관 대극장',
    dateLabel: '9/2(화) 19:30',
    dday: 'D-9',
    seatGrade: 'VIP석',
    seatDetail: '1층 2열',
    quantityLabel: '1매',
    price: 178000,
    listPrice: 190000,
    discountPct: 6,
    delivery: '지류 · 실물배송',
    deliveryFee: 3000,
    poster: '/assets/poster-laughs.svg',
    casting: '박효신 · 박강현',
    urgent: false,
    dutch: true,
  },
  {
    id: 'day6',
    title: 'DAY6 2026 WORLD TOUR',
    category: '콘서트',
    venue: 'KSPO DOME',
    dateLabel: '9/5(금) 20:00',
    dday: 'D-12',
    seatGrade: '스탠딩',
    seatDetail: 'A구역 312번',
    quantityLabel: '1매',
    price: 121000,
    listPrice: 132000,
    discountPct: 8,
    delivery: '모바일 · 공식양도',
    deliveryFee: 0,
    poster: '/assets/poster-day6.svg',
    casting: 'DAY6',
    urgent: false,
    dutch: false,
  },
  {
    id: 'deathnote',
    title: '뮤지컬 데스노트',
    category: '뮤지컬',
    venue: '충무아트센터 대극장',
    dateLabel: '9/9(화) 19:30',
    dday: 'D-16',
    seatGrade: 'VIP석',
    seatDetail: '1층 5열',
    quantityLabel: '2매 연석',
    price: 166000,
    listPrice: 170000,
    discountPct: 2,
    delivery: '모바일 · 공식양도',
    deliveryFee: 0,
    poster: '/assets/poster-deathnote.svg',
    casting: '옥주현 · 김준수',
    urgent: false,
    dutch: false,
  },
  {
    id: 'iu',
    title: 'IU THE GOLDEN HOUR',
    category: '콘서트',
    venue: '고척스카이돔',
    dateLabel: '9/13(토) 18:00',
    dday: 'D-20',
    seatGrade: 'R석',
    seatDetail: '1층 12열',
    quantityLabel: '2매 연석',
    price: 149000,
    listPrice: 154000,
    discountPct: 3,
    delivery: '지류 · 실물배송',
    deliveryFee: 3000,
    poster: '/assets/poster-iu.svg',
    casting: '아이유',
    urgent: false,
    dutch: false,
  },
]

export const initialAgents: Agent[] = [
  {
    id: 'agent-1',
    title: '뮤지컬 지킬앤하이드',
    poster: '/assets/poster-jekyll.svg',
    conditionSummary: 'VIP/R석 · 2매 연석 · 150,000원 이하',
    maxPrice: 150000,
    payMode: 'AUTO_PAY',
    status: 'ACTIVE',
    lastSeen: '방금 전',
  },
  {
    id: 'agent-2',
    title: 'DAY6 2026 WORLD TOUR',
    poster: '/assets/poster-day6.svg',
    conditionSummary: '스탠딩 · 1매 · 130,000원 이하',
    maxPrice: 130000,
    payMode: 'NOTIFY_ONLY',
    status: 'PAUSED',
    lastSeen: '2시간 전',
  },
]

export const initialOrders: Order[] = [
  {
    id: 'order-1',
    ticketId: 'jekyll',
    status: 'PAID',
    method: '현대카드 •••• 4921',
    amount: 148000,
    deliveryFee: 0,
    paidAtLabel: '방금',
  },
]

export const urgentItems: UrgentItem[] = [
  {
    id: 'jekyll',
    label: '양도 마감',
    value: '8/25 12:00',
    title: '지킬앤하이드',
    price: 148000,
    poster: '/assets/poster-jekyll.svg',
    deadline: true,
  },
  {
    id: 'laughs',
    label: '다음 인하까지',
    value: '00:42:16',
    title: '웃는 남자',
    price: 174000,
    poster: '/assets/poster-laughs.svg',
    deadline: false,
  },
]

export function searchTickets(all: Ticket[], q: string): Ticket[] {
  const needle = q.trim().toLowerCase()
  if (!needle) return all
  return all.filter((t) => t.title.toLowerCase().includes(needle))
}

export function agentFromDraft(draft: AgentDraft, seq: number): Agent {
  return {
    id: `agent-${seq}`,
    title: draft.title,
    poster: tickets.find((t) => t.title === draft.title)?.poster ?? '/assets/poster-jekyll.svg',
    conditionSummary: `${draft.seatGrade} · ${draft.quantityLabel} · ${won(draft.maxPrice)} 이하`,
    maxPrice: draft.maxPrice,
    payMode: draft.payMode,
    status: 'ACTIVE',
    lastSeen: '방금 전',
  }
}
