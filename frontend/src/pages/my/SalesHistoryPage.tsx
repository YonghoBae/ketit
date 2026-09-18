import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { useBackBarTitle } from '../../AppShell/backBarTitle'
import { ApiError, listingApi, tradeApi, type OwnedListing, type SellerOrderItem } from '../../api'
import { useAuth } from '../../auth/AuthProvider'
import { USE_MOCK_API } from '../../config/runtime'
import { ErrorState, LoadingState } from '../../features/common/AsyncState'
import { DealCard, EmptyNote, TabBar } from '../../features/my/ui'
import { useStore } from '../../data/store'

/**
 * 원본 `sales-history` 5736. 내 매물이므로 주문이 아니라 `sellerListings`에서 파생한다.
 * 원본 탭의 `완료 1`에 해당하는 매물이 데이터에 없어 실제 카운트(0)를 그린다.
 */
function MockSalesHistoryPage() {
  const { sellerListings, tickets, reverseListings } = useStore()
  const [tab, setTab] = useState('selling')
  useBackBarTitle(`판매 관리 (${sellerListings.length})`)

  const hidden = sellerListings.filter((listing) => !!listing.deletedAt)
  const visible = sellerListings.filter((listing) => !listing.deletedAt)
  const selling = visible.filter((listing) => listing.status !== 'SOLD')
  const sold = visible.filter((listing) => listing.status === 'SOLD')
  const shown = tab === 'selling' ? selling : tab === 'sold' ? sold : hidden

  return (
    <div>
      <h1 className="sr-only">판매 관리</h1>
      <TabBar
        active={tab}
        onSelect={setTab}
        tabs={[
          { id: 'selling', label: '판매 중', count: selling.length },
          { id: 'sold', label: '판매 내역', count: sold.length },
          { id: 'hidden', label: '숨긴 매물', count: hidden.length },
        ]}
      />
      <div className="grid gap-4 md:grid-cols-2">
        {shown.length === 0 && <EmptyNote action={{ label: '판매 등록하기', to: '/sell' }}>이 조건의 판매 매물이 없어요</EmptyNote>}
        {shown.map((listing) => {
          const ticket = tickets.find((t) => t.id === listing.ticketId)
          if (!ticket) return null
          const reverse = listing.reverseListingId
            ? reverseListings.find((r) => r.id === listing.reverseListingId)
            : undefined
          return (
            <DealCard
              key={listing.id}
              poster={ticket.poster}
              title={ticket.title}
              badge={listing.badge}
              price={reverse ? reverse.currentPrice : (listing.pricePerTicket ?? ticket.price)}
              nextPrice={reverse?.nextPrice}
              sub={listing.seatDetail}
              to={reverse ? `/reverse/listings/${reverse.id}` : `/tickets/${ticket.id}`}
              aside={<span className="text-xs text-ink-secondary">{listing.subLabel}</span>}
            />
          )
        })}
      </div>
    </div>
  )
}

const listingStatusText: Record<OwnedListing['status'], string> = {
  AVAILABLE: '판매 중', RESERVED: '예약 중', PAYMENT_PENDING: '결제 중', SUSPENDED_BY_POLICY: '판매 정지', SOLD: '판매 완료',
}

function ApiListingCard({ listing, hidden }: { listing: OwnedListing; hidden?: boolean }) {
  const startsAt = new Date(listing.sessionStartsAt).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
  return <article className="grid gap-2 rounded-md bg-surface p-4 shadow-sm">
    <div className="flex items-start justify-between gap-3"><div className="min-w-0"><h2 className="truncate font-bold">{listing.performanceTitle}</h2><p className="mt-1 text-xs text-ink-secondary">{startsAt} · {listing.seatGrade} · {listing.quantity}매</p></div><span className="shrink-0 rounded-pill bg-soft px-2 py-1 text-xs font-bold text-ink-secondary">{hidden ? '숨김' : listingStatusText[listing.status]}</span></div>
    <div className="flex items-end justify-between"><span className="text-xs text-ink-secondary">{listing.type === 'DUTCH' ? '더치옥션' : '일반판매'}</span><strong className="text-lg">{listing.currentUnitPrice.toLocaleString('ko-KR')}원</strong></div>
    <Link className="mt-1 inline-flex min-h-11 items-center justify-center rounded-md border border-line text-sm font-bold" to={`/my/listings?${hidden ? 'deleted=true' : `status=${listing.status}`}`}>매물 관리</Link>
  </article>
}

function ApiSoldCard({ order }: { order: SellerOrderItem }) {
  const startsAt = new Date(order.listing.sessionStartsAt).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
  return <article className="grid gap-2 rounded-md bg-surface p-4 shadow-sm">
    <div className="flex items-start justify-between gap-3"><div className="min-w-0"><h2 className="truncate font-bold">{order.listing.performanceTitle}</h2><p className="mt-1 text-xs text-ink-secondary">{startsAt} · {order.listing.seatGrade} · {order.quantity}매</p></div><span className="shrink-0 rounded-pill bg-green-soft px-2 py-1 text-xs font-bold text-brand-green">{order.status === 'CONFIRMED' ? '거래 완료' : listingStatusText.SOLD}</span></div>
    <div className="flex items-end justify-between"><span className="text-xs text-ink-secondary">정산 {order.settlementState ?? '대기'}</span><strong className="text-lg">{order.totalAmount.toLocaleString('ko-KR')}원</strong></div>
    <Link className="mt-1 inline-flex min-h-11 items-center justify-center rounded-md border border-line text-sm font-bold" to={`/trade/${order.id}`}>거래 상세</Link>
  </article>
}

function ApiSalesHistoryPage() {
  const { token } = useAuth()
  const [tab, setTab] = useState('selling')
  const [selling, setSelling] = useState<OwnedListing[]>([])
  const [hidden, setHidden] = useState<OwnedListing[]>([])
  const [sold, setSold] = useState<SellerOrderItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<unknown>(null)
  const [retry, setRetry] = useState(0)
  useBackBarTitle('판매 관리')

  useEffect(() => {
    let active = true
    queueMicrotask(() => {
      if (!active) return
      setLoading(true); setError(null)
      if (!token) { setError(new ApiError(401, 'UNAUTHENTICATED', '로그인이 필요합니다.')); setLoading(false); return }
      Promise.all([
        listingApi.mine(token, { deleted: false, limit: 100 }),
        listingApi.mine(token, { deleted: true, limit: 100 }),
        tradeApi.sellerOrders(token, { limit: 100 }),
      ]).then(([activeListings, hiddenListings, orderPage]) => {
        if (!active) return
        setSelling(activeListings.items.filter((item) => item.status !== 'SOLD'))
        setHidden(hiddenListings.items)
        setSold(orderPage.items)
      }).catch((cause) => { if (active) setError(cause) }).finally(() => { if (active) setLoading(false) })
    })
    return () => { active = false }
  }, [token, retry])

  const reload = useCallback(() => setRetry((value) => value + 1), [])
  const items = tab === 'selling' ? selling : tab === 'sold' ? sold : hidden
  return <div>
    <h1 className="sr-only">판매 관리</h1>
    <div className="mb-3 flex border-b border-line">
      {[['selling', '판매 중'], ['sold', '판매 내역'], ['hidden', '숨긴 매물']].map(([id, label]) => <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)} className={`min-h-11 flex-1 border-b-2 text-sm font-semibold ${tab === id ? 'border-green-deep text-brand-green' : 'border-transparent text-ink-secondary'}`}>{label}</button>)}
    </div>
    {loading && <LoadingState />}
    {!!error && <ErrorState error={error} action={<button className="min-h-11 rounded-md border border-line px-4 font-bold" onClick={reload}>다시 시도</button>} />}
    {!loading && !error && <div className="grid gap-3">{items.length === 0 ? <EmptyNote action={{ label: '판매 등록하기', to: '/sell' }}>이 조건의 판매 내역이 없어요</EmptyNote> : tab === 'sold' ? sold.map((order) => <ApiSoldCard key={order.id} order={order} />) : (tab === 'hidden' ? hidden : selling).map((listing) => <ApiListingCard key={listing.listingId} listing={listing} hidden={tab === 'hidden'} />)}</div>}
  </div>
}

export default function SalesHistoryPage() {
  return USE_MOCK_API ? <MockSalesHistoryPage /> : <ApiSalesHistoryPage />
}
