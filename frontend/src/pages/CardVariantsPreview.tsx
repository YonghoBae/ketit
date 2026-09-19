import { Link } from 'react-router'
import { discountPct, tickets, urgentById, won, type Ticket } from '../data/mockData'
import TicketTear from '../features/market/TicketTear'

/**
 * 매물 카드 후보 비교용 미리보기. 기준을 말로 정하는 대신 같은 데이터로 렌더해
 * 나란히 보고 고른다. 목업 모드에서만 라우트가 붙고, 고른 안을 `TicketCard`에
 * 반영한 뒤 이 파일은 지운다.
 *
 * 네 안 모두 같은 3개 매물·같은 토큰을 쓴다. 다른 것은 구조·위계·강조뿐이다.
 */
const SHOWN = tickets.slice(0, 3)

function clockLabel(ticket: Ticket) {
  const clock = urgentById[ticket.id]
  if (!ticket.urgent && !ticket.dutch) return null
  if (clock) return `${clock.deadline ? '마감' : '인하까지'} ${clock.value}`
  return ticket.urgent ? '마감임박' : '자동인하 중'
}

/** A — 지금 화면. 비교 기준이라 `TicketCard`와 같은 값으로 둔다. */
function CardA({ ticket }: { ticket: Ticket }) {
  return (
    <Link to={`/tickets/${ticket.id}`} className="flex gap-3 rounded-md bg-surface p-3 md:flex-col md:p-4">
      <img src={ticket.poster} alt="" className="-my-3 -ml-3 w-24 shrink-0 self-stretch rounded-l-md object-cover md:m-0 md:aspect-[2/3] md:w-full md:self-auto md:rounded-sm" />
      <TicketTear className="md:-mx-4 md:my-0 md:h-px md:w-auto md:self-auto md:bg-[repeating-linear-gradient(to_right,var(--color-muted2)_0_3px,transparent_3px_9px)]" />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {clockLabel(ticket) && (
          <span className="w-fit rounded-pill bg-orange-soft px-2 py-0.5 text-xs font-semibold text-ink tabular-nums">{clockLabel(ticket)}</span>
        )}
        <h3 className="text-base font-bold text-ink">{ticket.title}</h3>
        <p className="text-xs text-ink-secondary">{ticket.dateLabel} · {ticket.dday}</p>
        <p className="text-xs text-ink-secondary">{ticket.seatGrade} {ticket.seatDetail} · {ticket.quantityLabel}</p>
        <div className="mt-auto">
          <p className="text-lg font-bold text-ink">{won(ticket.price)}</p>
          <p className="text-xs text-ink-secondary">정가 {won(ticket.listPrice)} <span className="text-brand-green">-{discountPct(ticket.listPrice, ticket.price)}%</span></p>
        </div>
      </div>
    </Link>
  )
}

/**
 * B — 포스터가 주인공. 모바일에서도 2열 세로 카드다(KREAM 쪽). 공연으로 사는
 * 물건이라 무엇을 사는지가 먼저 보인다. 대가는 밀도 — 한 화면에 4장뿐이다.
 */
function CardB({ ticket }: { ticket: Ticket }) {
  return (
    <Link to={`/tickets/${ticket.id}`} className="flex flex-col gap-2 rounded-md bg-surface p-3">
      <div className="relative">
        <img src={ticket.poster} alt="" className="aspect-[2/3] w-full rounded-sm object-cover" />
        {clockLabel(ticket) && (
          <span className="absolute left-2 top-2 rounded-pill bg-ink/85 px-2 py-0.5 text-xs font-semibold text-surface tabular-nums">{clockLabel(ticket)}</span>
        )}
      </div>
      <TicketTear className="-mx-3! my-0! h-px! w-auto! self-auto! bg-[repeating-linear-gradient(to_right,var(--color-muted2)_0_3px,transparent_3px_9px)]!" />
      <div className="flex min-w-0 flex-col gap-0.5">
        <h3 className="truncate text-base font-bold text-ink">{ticket.title}</h3>
        <p className="truncate text-xs text-ink-secondary">{ticket.dateLabel}</p>
        <p className="truncate text-xs text-ink-secondary">{ticket.seatGrade} {ticket.seatDetail}</p>
        <p className="mt-1 text-lg font-bold text-ink">{won(ticket.price)}</p>
        <p className="text-xs text-ink-secondary">정가 {won(ticket.listPrice)} <span className="text-brand-green">-{discountPct(ticket.listPrice, ticket.price)}%</span></p>
      </div>
    </Link>
  )
}

/**
 * C — 선도 그림자도 없다. 목록은 카드 묶음이 아니라 한 덩어리 리스트가 되고
 * 행 사이만 얇은 선으로 가른다. 경계가 하나뿐이라 무엇이 한 항목인지 헷갈리지
 * 않는다. 대가는 절취선 — 카드가 아니니 티켓 모양이 성립하지 않는다.
 */
function CardC({ ticket }: { ticket: Ticket }) {
  return (
    <Link to={`/tickets/${ticket.id}`} className="flex gap-4 py-4">
      <img src={ticket.poster} alt="" className="h-28 w-20 shrink-0 rounded-sm object-cover" />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <h3 className="truncate text-base font-bold text-ink">{ticket.title}</h3>
        <p className="truncate text-xs text-ink-secondary">
          {ticket.dateLabel} · {ticket.venue}
          {clockLabel(ticket) && <span className="ml-1.5 font-semibold text-ink tabular-nums">{clockLabel(ticket)}</span>}
        </p>
        <p className="truncate text-xs text-ink-secondary">{ticket.seatGrade} {ticket.seatDetail} · {ticket.quantityLabel}</p>
        <div className="mt-auto flex flex-wrap items-baseline gap-x-2">
          <p className="text-lg font-bold text-ink">{won(ticket.price)}</p>
          <p className="text-xs text-ink-secondary line-through">{won(ticket.listPrice)}</p>
        </div>
      </div>
    </Link>
  )
}

/**
 * D — 구조는 A와 같고 위계만 올린다. 가격이 카드에서 가장 큰 글자가 되고
 * 할인율은 초록 채움이 된다. 지금 초록(`#74d199`)은 너무 연해 강조로 읽히지
 * 않으므로 진한 쪽(`#267a4d`)을 쓴다.
 */
function CardD({ ticket }: { ticket: Ticket }) {
  return (
    <Link to={`/tickets/${ticket.id}`} className="flex gap-3 rounded-md bg-surface p-3 md:flex-col md:p-4">
      <img src={ticket.poster} alt="" className="-my-3 -ml-3 w-24 shrink-0 self-stretch rounded-l-md object-cover md:m-0 md:aspect-[2/3] md:w-full md:self-auto md:rounded-sm" />
      <TicketTear className="md:-mx-4 md:my-0 md:h-px md:w-auto md:self-auto md:bg-[repeating-linear-gradient(to_right,var(--color-muted2)_0_3px,transparent_3px_9px)]" />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {clockLabel(ticket) && (
          <span className="w-fit rounded-pill bg-orange-soft px-2 py-0.5 text-xs font-semibold text-ink tabular-nums">{clockLabel(ticket)}</span>
        )}
        <h3 className="text-sm font-bold text-ink">{ticket.title}</h3>
        <p className="text-xs text-ink-secondary">{ticket.dateLabel} · {ticket.seatGrade} {ticket.seatDetail}</p>
        <div className="mt-auto flex flex-wrap items-baseline gap-x-2">
          <p className="text-xl font-extrabold text-ink">{won(ticket.price)}</p>
          <span className="rounded-pill bg-green-deep px-1.5 py-0.5 text-xs font-bold text-surface tabular-nums">-{discountPct(ticket.listPrice, ticket.price)}%</span>
          <p className="text-xs text-ink-secondary line-through">{won(ticket.listPrice)}</p>
        </div>
      </div>
    </Link>
  )
}

const VARIANTS = [
  { key: 'A', title: 'A · 지금 화면', note: '비교 기준. 포스터 96px, 가격 text-lg', grid: 'flex flex-col gap-6 md:grid md:grid-cols-3', Card: CardA },
  { key: 'B', title: 'B · 포스터가 주인공', note: '모바일도 2열. 무엇을 사는지 먼저 보인다', grid: 'grid grid-cols-2 gap-6 md:grid-cols-4', Card: CardB },
  { key: 'C', title: 'C · 선·그림자 없음', note: '한 덩어리 리스트. 절취선을 포기한다', grid: 'flex flex-col divide-y divide-line-subtle rounded-md bg-surface px-4', Card: CardC },
  { key: 'D', title: 'D · 가격·강조 위계', note: '구조는 A. 가격이 가장 큰 글자, 초록 채움', grid: 'flex flex-col gap-6 md:grid md:grid-cols-3', Card: CardD },
]

export default function CardVariantsPreview() {
  return (
    <div className="flex flex-col gap-10">
      {/* 백바가 제목을 그린다. 보이게 두면 두 번 찍힌다. */}
      <h1 className="sr-only">매물 카드 후보</h1>
      {VARIANTS.map(({ key, title, note, grid, Card }) => (
        <section key={key} className="flex flex-col gap-3">
          <div>
            <h2 className="text-base font-extrabold text-ink">{title}</h2>
            <p className="text-xs text-ink-secondary">{note}</p>
          </div>
          <div className={grid}>
            {SHOWN.map((ticket) => <Card key={ticket.id} ticket={ticket} />)}
          </div>
        </section>
      ))}
    </div>
  )
}
