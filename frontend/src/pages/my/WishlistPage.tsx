import { useState } from 'react'
import { useBackBarTitle } from '../../AppShell/backBarTitle'
import { refCard } from '../../features/my/derive'
import { DealCard, EmptyNote, HeartButton, TabBar } from '../../features/my/ui'
import { useStore } from '../../data/store'

/** 원본 `wishlist` 5804. 탭 카운트는 배열에서 계산한다. */
export default function WishlistPage() {
  const { wishlist, tickets, reverseListings, toggleWishlist } = useStore()
  const [tab, setTab] = useState('all')
  useBackBarTitle(`관심 티켓 (${wishlist.length})`)

  const auction = wishlist.filter((w) => w.reverseListingId)
  const general = wishlist.filter((w) => !w.reverseListingId)
  const shown = tab === 'auction' ? auction : tab === 'general' ? general : wishlist

  return (
    <div>
      <h1 className="sr-only">관심 티켓</h1>
      <TabBar
        active={tab}
        onSelect={setTab}
        tabs={[
          { id: 'all', label: '전체', count: wishlist.length },
          { id: 'auction', label: '자동인하', count: auction.length },
          { id: 'general', label: '일반 판매', count: general.length },
        ]}
      />
      <div className="grid gap-4 md:grid-cols-2">
        {shown.length === 0 && <EmptyNote action={{ label: '매물 둘러보기', to: '/' }}>찜한 티켓이 없어요</EmptyNote>}
        {shown.map((ref) => {
          const card = refCard(ref, tickets, reverseListings)
          if (!card) return null
          return (
            <DealCard
              key={ref.id}
              poster={card.ticket.poster}
              title={card.ticket.title}
              badge={ref.badge}
              price={card.price}
              nextPrice={card.nextPrice}
              sub={card.sub}
              to={card.to}
              aside={
                <HeartButton
                  title={card.ticket.title}
                  active
                  onToggle={() => toggleWishlist(ref.ticketId)}
                />
              }
            />
          )
        })}
      </div>
    </div>
  )
}
