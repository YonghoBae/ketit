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
  /** 원본 detail `러닝타임` 값. `jekyll`만 원본 전사, 나머지는 창작. */
  runtime: string
  /** 원본 detail `관람등급` 값. `jekyll`만 원본 전사, 나머지는 창작. */
  ageRating: string
  /** 양도 방식 선택지. 원본 detail `양도 방식` 블록. */
  deliveryOptions: string[]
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
  /** 희망 회차. 원본 agent-home 조건 줄 앞부분. */
  sessionLabel: string
  conditionSummary: string
  /** 좌석 형태 (+ 연석 보증). */
  seatTypeLabel: string
  /** 최소 판매자 신뢰점수. */
  trustScore: string
  /** 예약구매 만료 조건. */
  expiry: string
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
  /** 희망 회차 (복수 선택). 비어 있으면 전체 회차. */
  sessions: string[]
  quantityLabel: string
  seatType: string
  seatGrade: string
  requireAdjacent: boolean
  maxPrice: number
  trustScore: string
  expiry: string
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
    runtime: '160분 (인터미션 20분)',
    ageRating: '만 8세 이상',
    deliveryOptions: ['공식 양도', '직접 수령'],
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
    runtime: '165분 (인터미션 20분)',
    ageRating: '만 8세 이상',
    deliveryOptions: ['실물 배송', '직접 수령'],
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
    runtime: '180분 (인터미션 없음)',
    ageRating: '만 7세 이상',
    deliveryOptions: ['공식 양도', '직접 수령'],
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
    runtime: '155분 (인터미션 20분)',
    ageRating: '만 8세 이상',
    deliveryOptions: ['공식 양도', '직접 수령'],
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
    runtime: '150분 (인터미션 없음)',
    ageRating: '만 7세 이상',
    deliveryOptions: ['실물 배송', '직접 수령'],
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
    sessionLabel: '8/25, 8/27',
    conditionSummary: 'VIP/R석 · 2매 연석 · 150,000원 이하',
    seatTypeLabel: '지정석 (RESERVED) · 연석 보증',
    trustScore: '4.0점 이상',
    expiry: '회차 시작 3시간 전 자동 종료',
    maxPrice: 150000,
    payMode: 'AUTO_PAY',
    status: 'ACTIVE',
    lastSeen: '방금 전',
  },
  {
    id: 'agent-2',
    title: 'DAY6 2026 WORLD TOUR',
    poster: '/assets/poster-day6.svg',
    sessionLabel: '9/5(금) 회차',
    conditionSummary: '스탠딩 · 1매 · 130,000원 이하',
    seatTypeLabel: '스탠딩 (STANDING)',
    trustScore: '무관',
    expiry: '회차 당일 자동 종료',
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
    sessionLabel: draft.sessions.length ? draft.sessions.join(', ') : '전체 회차',
    conditionSummary: `${draft.seatGrade} · ${draft.quantityLabel} · ${won(draft.maxPrice)} 이하`,
    seatTypeLabel: draft.requireAdjacent ? `${draft.seatType} · 연석 보증` : draft.seatType,
    trustScore: draft.trustScore,
    expiry: draft.expiry,
    maxPrice: draft.maxPrice,
    payMode: draft.payMode,
    status: 'ACTIVE',
    lastSeen: '방금 전',
  }
}

/* ── Phase 2 fixtures (ported from getit.html @ bbe9b00) ───────────────── */

export type Session = {
  id: string
  /** 원본 `.round .day` — 날짜 + 요일 */
  dayLabel: string
  timeLabel: string
  /** `최저 14.8만` 또는 `매물 없음` */
  lowestLabel: string
  soldOut: boolean
}

export type SessionBoard = {
  /** 원본 회차 선택 헤더 우측 문구 */
  note: string
  sessions: Session[]
}

/** 티켓별 회차 목록. `jekyll`은 원본 detail 화면 값 그대로. */
export const sessionBoards: Record<string, SessionBoard> = {
  jekyll: {
    note: '8월 · 매물 14건',
    sessions: [
      { id: 'jekyll-0824', dayLabel: '8/24 일', timeLabel: '14:00', lowestLabel: '최저 15.2만', soldOut: false },
      { id: 'jekyll-0825', dayLabel: '8/25 월', timeLabel: '19:30', lowestLabel: '최저 14.8만', soldOut: false },
      { id: 'jekyll-0827', dayLabel: '8/27 수', timeLabel: '19:30', lowestLabel: '최저 15.5만', soldOut: false },
      { id: 'jekyll-0828', dayLabel: '8/28 목', timeLabel: '14:00', lowestLabel: '매물 없음', soldOut: true },
      { id: 'jekyll-0829', dayLabel: '8/29 금', timeLabel: '19:30', lowestLabel: '최저 16.0만', soldOut: false },
    ],
  },
  laughs: {
    note: '9월 · 매물 6건',
    sessions: [
      { id: 'laughs-0902', dayLabel: '9/2 화', timeLabel: '19:30', lowestLabel: '최저 17.4만', soldOut: false },
      { id: 'laughs-0904', dayLabel: '9/4 목', timeLabel: '19:30', lowestLabel: '최저 17.8만', soldOut: false },
      { id: 'laughs-0906', dayLabel: '9/6 토', timeLabel: '14:00', lowestLabel: '매물 없음', soldOut: true },
    ],
  },
  day6: {
    note: '9월 · 매물 9건',
    sessions: [
      { id: 'day6-0905', dayLabel: '9/5 금', timeLabel: '20:00', lowestLabel: '최저 12.1만', soldOut: false },
      { id: 'day6-0906', dayLabel: '9/6 토', timeLabel: '18:00', lowestLabel: '최저 12.6만', soldOut: false },
      { id: 'day6-0907', dayLabel: '9/7 일', timeLabel: '18:00', lowestLabel: '매물 없음', soldOut: true },
    ],
  },
  deathnote: {
    note: '9월 · 매물 5건',
    sessions: [
      { id: 'deathnote-0909', dayLabel: '9/9 화', timeLabel: '19:30', lowestLabel: '최저 16.6만', soldOut: false },
      { id: 'deathnote-0911', dayLabel: '9/11 목', timeLabel: '19:30', lowestLabel: '최저 16.9만', soldOut: false },
    ],
  },
  iu: {
    note: '9월 · 매물 7건',
    sessions: [
      { id: 'iu-0913', dayLabel: '9/13 토', timeLabel: '18:00', lowestLabel: '최저 14.9만', soldOut: false },
      { id: 'iu-0914', dayLabel: '9/14 일', timeLabel: '17:00', lowestLabel: '최저 15.3만', soldOut: false },
    ],
  },
}

export type Seller = {
  name: string
  /** 아바타에 쓰는 이니셜 */
  initials: string
  trustScore: number
  tradeCount: number
  verified: boolean
  /** 원본 판매자 카드 보조 문구 */
  summary: string
}

/** 티켓별 판매자. `jekyll`은 원본 detail 판매자 카드 값 그대로. */
export const sellersByTicket: Record<string, Seller> = {
  jekyll: {
    name: '제이엠',
    initials: 'JM',
    trustScore: 4.8,
    tradeCount: 14,
    verified: true,
    summary: '휴대전화 본인인증 완료 · 누적 판매 14건 · 판매자 취소 0회',
  },
  laughs: {
    name: '하니',
    initials: 'HN',
    trustScore: 4.6,
    tradeCount: 9,
    verified: true,
    summary: '휴대전화 본인인증 완료 · 누적 판매 9건 · 판매자 취소 0회',
  },
  day6: {
    name: '데이식스팬',
    initials: 'D6',
    trustScore: 4.9,
    tradeCount: 22,
    verified: true,
    summary: '휴대전화 본인인증 완료 · 누적 판매 22건 · 판매자 취소 0회',
  },
  deathnote: {
    name: '노트',
    initials: 'NT',
    trustScore: 4.4,
    tradeCount: 6,
    verified: true,
    summary: '휴대전화 본인인증 완료 · 누적 판매 6건 · 판매자 취소 1회',
  },
  iu: {
    name: '유애나',
    initials: 'UA',
    trustScore: 4.7,
    tradeCount: 11,
    verified: true,
    summary: '휴대전화 본인인증 완료 · 누적 판매 11건 · 판매자 취소 0회',
  },
}

export type TransferEvent = {
  id: string
  title: string
  description: string
  /** fixture 문자열. Date/타이머를 쓰지 않는다. */
  timeLabel: string
  done: boolean
}

/** 원본 `trade` 화면의 양도 진행 타임라인. 1단계는 주문 값을 그대로 쓴다. */
export function transferEvents(order: Order): TransferEvent[] {
  return [
    {
      id: 'paid',
      title: '안전결제 완료',
      description: `${order.method} · ${won(order.amount)}`,
      timeLabel: order.paidAtLabel,
      done: true,
    },
    {
      id: 'requested',
      title: '판매자에게 양도 요청 전달',
      description: '판매자가 양도 준비 중이에요.',
      timeLabel: order.paidAtLabel,
      done: true,
    },
    {
      id: 'waiting',
      title: '양도 대기',
      description: '예매처 양도 링크가 등록되면 알려드릴게요.',
      timeLabel: order.status === 'CONFIRMED' ? '완료' : '대기',
      done: order.status === 'CONFIRMED',
    },
    {
      id: 'confirmed',
      title: '양도 확인 · 구매확정',
      description: '예매처에서 내 예매 내역을 확인한 뒤 구매를 확정해요.',
      timeLabel: order.status === 'CONFIRMED' ? '완료' : '대기',
      done: order.status === 'CONFIRMED',
    },
  ]
}

/** 원본 `agent-form-create`의 칩 텍스트. */
export const agentFormOptions = {
  sessions: ['8/25(월) 19:30', '8/27(수) 19:30', '8/29(금) 19:30', '8/30(토) 14:00'],
  quantities: ['1매', '2매', '3매', '4매'],
  seatTypes: ['지정석 (RESERVED)', '스탠딩 (STANDING)'],
  seatGrades: ['VIP석 / R석', 'S석 이상', '전체 등급'],
  trustScores: ['무관', '3.5점 이상', '4.0점 이상', '4.5점 이상'],
  expiries: ['회차 시작 3시간 전 자동 종료', '회차 당일 자동 종료', '직접 종료할 때까지 유지'],
}
