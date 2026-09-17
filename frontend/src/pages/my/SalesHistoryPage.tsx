import { useState } from 'react'
import { useBackBarTitle } from '../../AppShell/backBarTitle'
import { DealCard, EmptyNote, TabBar } from '../../features/my/ui'
import { useStore } from '../../data/store'

/**
 * 원본 `sales-history` 5736. 내 매물이므로 주문이 아니라 `sellerListings`에서 파생한다.
 * 원본 탭의 `완료 1`에 해당하는 매물이 데이터에 없어 실제 카운트(0)를 그린다.
 */
export default function SalesHistoryPage() {
  const { sellerListings, tickets, reverseListings } = useStore()
  const [tab, setTab] = useState('all')
  useBackBarTitle(`판매 내역 (${sellerListings.length})`)

  const dutch = sellerListings.filter((l) => l.kind === 'DUTCH')
  const normal = sellerListings.filter((l) => l.kind === 'NORMAL')
  const sold = sellerListings.filter((l) => l.status === 'SOLD')
  const shown =
    tab === 'dutch' ? dutch : tab === 'normal' ? normal : tab === 'sold' ? sold : sellerListings

  return (
    <div>
      <h1 className="sr-only">판매 내역</h1>
      <TabBar
        active={tab}
        onSelect={setTab}
        tabs={[
          { id: 'all', label: '전체', count: sellerListings.length },
          { id: 'dutch', label: '자동인하', count: dutch.length },
          { id: 'normal', label: '일반판매', count: normal.length },
          { id: 'sold', label: '완료', count: sold.length },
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
