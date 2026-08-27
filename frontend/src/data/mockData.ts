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
  delivery: string
  /** 원본 detail `러닝타임` 값. `jekyll`만 원본 전사, 나머지는 창작. */
  runtime: string
  /** 원본 detail `관람등급` 값. `jekyll`만 원본 전사, 나머지는 창작. */
  ageRating: string
  /** 양도 방식 선택지. 원본 detail `양도 방식` 블록. */
  deliveryOptions: string[]
  /** 원본 detail `양도 방식` 설명 문단. */
  transferNote: string
  /** 이 매물이 걸린 회차 (`sessionBoards`의 id). */
  sessionId: string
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

/** 프로토타입 전역 결제수단. 주문 fixture와 예약구매 검토 화면이 함께 쓴다. */
export const paymentMethodLabel = '현대카드 •••• 4921'

export const won = (value: number) => `${value.toLocaleString('ko-KR')}원`

/**
 * 할인율은 저장하지 않고 정가·판매가에서 계산한다 — 두 값과 어긋날 수 없다.
 * 소수 첫째 자리까지 (`148,000 / 160,000` → `7.5`).
 */
export const discountPct = (listPrice: number, price: number) =>
  Number((((listPrice - price) / listPrice) * 100).toFixed(1))

export const tickets: Ticket[] = [
  {
    id: 'jekyll',
    sessionId: 'jekyll-0825',
    transferNote:
      '모바일 티켓이라 지류 발송 없이 결제 즉시 양도할 수 있어요. 공식 양도는 인터파크 티켓 양도 기능으로 공연 당일 12:00까지 전달되고, D-1 같은 임박 회차에도 안전해요.',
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
    sessionId: 'laughs-0902',
    transferNote:
      '지류 티켓이라 등기 발송으로 양도돼요. 공연 당일 12:00까지 도착하도록 발송되며, 직접 수령을 고르면 공연장에서 앱으로 양도해요.',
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
    sessionId: 'day6-0905',
    transferNote:
      '모바일 티켓이라 지류 발송 없이 결제 즉시 양도할 수 있어요. 공식 양도는 예매처 티켓 양도 기능으로 공연 당일 12:00까지 전달돼요.',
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
    sessionId: 'deathnote-0909',
    transferNote:
      '모바일 티켓이라 지류 발송 없이 결제 즉시 양도할 수 있어요. 공식 양도는 예매처 티켓 양도 기능으로 공연 당일 12:00까지 전달돼요.',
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
    sessionId: 'iu-0913',
    transferNote:
      '지류 티켓이라 등기 발송으로 양도돼요. 공연 당일 12:00까지 도착하도록 발송되며, 직접 수령을 고르면 공연장에서 앱으로 양도해요.',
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
    method: paymentMethodLabel,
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

/** 시드 카드와 같은 짧은 회차 표기: `8/25(월) 19:30` → `8/25`. */
export const shortSessionLabel = (sessions: string[]) =>
  sessions.length ? sessions.map((s) => s.split('(')[0]).join(', ') : '전체 회차'

/** 공연명으로 포스터를 찾고, 모르는 공연은 기본 포스터로 떨어진다. */
export const posterForTitle = (title: string) =>
  tickets.find((t) => t.title === title)?.poster ?? '/assets/poster-jekyll.svg'

export function agentFromDraft(draft: AgentDraft, seq: number): Agent {
  return {
    id: `agent-${seq}`,
    title: draft.title,
    poster: posterForTitle(draft.title),
    // 시드 카드(`initialAgents[0]`)와 같은 짧은 표기로 맞춘다:
    // `8/25(월) 19:30` → `8/25`, `VIP석 / R석` → `VIP/R석`, `2매` → `2매 연석`.
    sessionLabel: shortSessionLabel(draft.sessions),
    conditionSummary: `${draft.seatGrade.replace(/석 \/ /g, '/')} · ${draft.quantityLabel}${
      draft.requireAdjacent ? ' 연석' : ''
    } · ${won(draft.maxPrice)} 이하`,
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
  /** 원본 `.dday` 배지. 기준일은 8/24 (jekyll 8/25 회차가 D-1). */
  dday: string
  /** `최저 14.8만` 또는 `매물 없음` */
  lowestLabel: string
  soldOut: boolean
}

/**
 * 원본 detail `.showtime` 표기 — `8/25(월) 19:30`. 회차 픽커의 `8/25 월`을
 * 그대로 쓰지 않고 원본 형식으로 되돌린다.
 */
export const sessionShowtime = (session: Session) =>
  `${session.dayLabel.replace(/ (\S+)$/, '($1)')} ${session.timeLabel}`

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
      { id: 'jekyll-0824', dayLabel: '8/24 일', timeLabel: '14:00', lowestLabel: '최저 15.2만', dday: 'D-DAY', soldOut: false },
      { id: 'jekyll-0825', dayLabel: '8/25 월', timeLabel: '19:30', lowestLabel: '최저 14.8만', dday: 'D-1', soldOut: false },
      { id: 'jekyll-0827', dayLabel: '8/27 수', timeLabel: '19:30', lowestLabel: '최저 15.5만', dday: 'D-3', soldOut: false },
      { id: 'jekyll-0828', dayLabel: '8/28 목', timeLabel: '14:00', lowestLabel: '매물 없음', dday: 'D-4', soldOut: true },
      { id: 'jekyll-0829', dayLabel: '8/29 금', timeLabel: '19:30', lowestLabel: '최저 16.0만', dday: 'D-5', soldOut: false },
    ],
  },
  laughs: {
    note: '9월 · 매물 6건',
    sessions: [
      { id: 'laughs-0902', dayLabel: '9/2 화', timeLabel: '19:30', lowestLabel: '최저 17.4만', dday: 'D-9', soldOut: false },
      { id: 'laughs-0904', dayLabel: '9/4 목', timeLabel: '19:30', lowestLabel: '최저 17.8만', dday: 'D-11', soldOut: false },
      { id: 'laughs-0906', dayLabel: '9/6 토', timeLabel: '14:00', lowestLabel: '매물 없음', dday: 'D-13', soldOut: true },
    ],
  },
  day6: {
    note: '9월 · 매물 9건',
    sessions: [
      { id: 'day6-0905', dayLabel: '9/5 금', timeLabel: '20:00', lowestLabel: '최저 12.1만', dday: 'D-12', soldOut: false },
      { id: 'day6-0906', dayLabel: '9/6 토', timeLabel: '18:00', lowestLabel: '최저 12.6만', dday: 'D-13', soldOut: false },
      { id: 'day6-0907', dayLabel: '9/7 일', timeLabel: '18:00', lowestLabel: '매물 없음', dday: 'D-14', soldOut: true },
    ],
  },
  deathnote: {
    note: '9월 · 매물 5건',
    sessions: [
      { id: 'deathnote-0909', dayLabel: '9/9 화', timeLabel: '19:30', lowestLabel: '최저 16.6만', dday: 'D-16', soldOut: false },
      { id: 'deathnote-0911', dayLabel: '9/11 목', timeLabel: '19:30', lowestLabel: '최저 16.9만', dday: 'D-18', soldOut: false },
    ],
  },
  iu: {
    note: '9월 · 매물 7건',
    sessions: [
      { id: 'iu-0913', dayLabel: '9/13 토', timeLabel: '18:00', lowestLabel: '최저 14.9만', dday: 'D-20', soldOut: false },
      { id: 'iu-0914', dayLabel: '9/14 일', timeLabel: '17:00', lowestLabel: '최저 15.3만', dday: 'D-21', soldOut: false },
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
  /** 일어나지 않은 채 지나간 단계 (`대기`가 아니라 `해당 없음`). */
  skipped: boolean
}

/**
 * 두 타임라인(양도 진행 · 주문 상태 흐름)이 같은 주문에서 서로 다른 이야기를
 * 하지 않도록, 단계 진행 여부를 여기 한 곳에서만 판정한다.
 *
 * `TICKET_SENT`는 판매자의 이행 기록일 뿐 다른 전이의 전제가 아니다
 * (ESCROW-STATE-001). 구매확정은 `PAID`에서도 할 수 있으므로
 * (ESCROW-STATE-002) `PAID → CONFIRMED` 주문에서 티켓 전달은 **일어나지 않은
 * 채 지나간 단계**다 — 완료로 표시하지 않고 `해당 없음`으로 남긴다.
 */
export function orderProgress(order: Order) {
  const ticketSent = order.status === 'TICKET_SENT'
  const confirmed = order.status === 'CONFIRMED'
  return { confirmed, ticketSent, ticketSentSkipped: confirmed && !ticketSent }
}

/** 원본 `trade` 화면의 양도 진행 타임라인. 1단계는 주문 값을 그대로 쓴다. */
export function transferEvents(order: Order): TransferEvent[] {
  const { confirmed, ticketSent, ticketSentSkipped } = orderProgress(order)
  return [
    {
      id: 'paid',
      title: '안전결제 완료',
      description: `${order.method} · ${won(order.amount)}`,
      timeLabel: order.paidAtLabel,
      done: true,
      skipped: false,
    },
    {
      id: 'requested',
      title: '판매자에게 양도 요청 전달',
      description: '판매자가 양도 준비 중이에요.',
      timeLabel: order.paidAtLabel,
      done: true,
      skipped: false,
    },
    {
      id: 'waiting',
      title: '양도 대기',
      description: ticketSent
        ? '판매자가 예매처 양도 링크를 보냈어요.'
        : ticketSentSkipped
          ? '판매자 양도 기록 없이 구매확정해서 이 단계는 지나갔어요.'
          : '예매처 양도 링크가 등록되면 알려드릴게요.',
      timeLabel: ticketSent ? '완료' : ticketSentSkipped ? '해당 없음' : '대기',
      done: ticketSent,
      skipped: ticketSentSkipped,
    },
    {
      id: 'confirmed',
      title: '양도 확인 · 구매확정',
      description: confirmed
        ? '구매자가 구매를 확정했어요.'
        : '예매처에서 내 예매 내역을 확인한 뒤 구매를 확정해요.',
      timeLabel: confirmed ? '완료' : '대기',
      done: confirmed,
      skipped: false,
    },
  ]
}

export type EscrowStep = {
  title: string
  body: string
  state: string
  done: boolean
  skipped: boolean
}

/**
 * 원본 `escrow` 화면의 주문 상태 흐름. `transferEvents`와 같은 `orderProgress`를
 * 쓰므로 2단계(티켓 전달)와 양도 타임라인의 `양도 대기`는 항상 같은 상태다.
 */
export function escrowSteps(order: Order): EscrowStep[] {
  const { confirmed, ticketSent, ticketSentSkipped } = orderProgress(order)
  return [
    {
      title: '1. 결제 완료 (PAID)',
      body: '등록된 카드로 안전결제가 승인되었어요.',
      state: '완료',
      done: true,
      skipped: false,
    },
    {
      title: '2. 티켓 전달 (TICKET_SENT)',
      body: ticketSentSkipped
        ? '판매자 전달 기록 없이 구매확정돼서 이 단계는 기록되지 않았어요.'
        : '판매자가 모바일 티켓 링크를 구매자에게 전송해요.',
      state: ticketSent ? '완료' : ticketSentSkipped ? '해당 없음' : '대기',
      done: ticketSent,
      skipped: ticketSentSkipped,
    },
    {
      title: '3. GETIT 대금 보관 (에스크로)',
      body: '입장 거부 등 현장 확인을 위해 공연 시점까지 대금을 보호해요.',
      state: confirmed ? '보관 해제' : '보관 중',
      done: confirmed,
      skipped: false,
    },
    {
      title: '4. 구매확정 → 판매자 정산 (CONFIRMED)',
      body: '구매확정 시 판매자 정산계좌로 대금이 100% 입금돼요.',
      state: confirmed ? '정산 완료' : '대기',
      done: confirmed,
      skipped: false,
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
