import { Navigate, useNavigate, useParams } from 'react-router'
import { useStore } from '../data/store'
import PriceBreakdown from '../features/ticket/PriceBreakdown'

export default function TicketDetailPage() {
  const { ticketId } = useParams()
  const { getTicket, createOrder } = useStore()
  const navigate = useNavigate()
  const ticket = getTicket(ticketId ?? '')

  if (!ticket) return <Navigate to="/" replace />

  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-bold text-ink">티켓 상세</h1>
      <div className="grid grid-cols-1 gap-6 md:grid-cols-[320px_1fr]">
        <img
          src={ticket.poster}
          alt=""
          width={320}
          height={440}
          className="aspect-[8/11] w-full rounded-md object-cover shadow-md"
        />
        <div className="flex flex-col gap-4">
          <div>
            <h2 className="text-xl font-bold text-ink">{ticket.title}</h2>
            <p className="mt-1 text-sm text-ink-secondary">
              {ticket.dateLabel} · {ticket.dday}
            </p>
          </div>
          <dl className="grid grid-cols-2 gap-3 rounded-md bg-surface p-4">
            <div>
              <dt className="text-xs text-ink-secondary">공연장</dt>
              <dd className="text-sm font-semibold text-ink">{ticket.venue}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-secondary">좌석</dt>
              <dd className="text-sm font-semibold text-ink">
                {ticket.seatGrade} {ticket.seatDetail} · {ticket.quantityLabel}
              </dd>
            </div>
            <div className="col-span-2">
              <dt className="text-xs text-ink-secondary">캐스팅</dt>
              <dd className="text-sm font-semibold text-ink">{ticket.casting}</dd>
            </div>
          </dl>
          <PriceBreakdown
            listPrice={ticket.listPrice}
            price={ticket.price}
            discountPct={ticket.discountPct}
            deliveryFee={ticket.deliveryFee}
            deliveryLabel={ticket.delivery}
          />
          <button
            type="button"
            onClick={() => navigate(`/trade/${createOrder(ticket.id).id}`)}
            className="min-h-[52px] rounded-md bg-green-deep text-base font-bold text-surface transition-colors hover:bg-green"
          >
            안전결제로 구매하기
          </button>
          <p className="text-xs text-ink-secondary">
            결제 대금은 GETIT 에스크로가 보관하며, 구매확정 시 판매자에게 정산돼요.
          </p>
        </div>
      </div>
    </div>
  )
}
