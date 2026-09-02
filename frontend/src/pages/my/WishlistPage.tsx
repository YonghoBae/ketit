import { useState } from 'react'
import { useBackBarAction, useBackBarTitle } from '../../AppShell/backBarTitle'
import { refCard } from '../../features/my/derive'
import { DealCard, EmptyNote, HeartButton, TabBar } from '../../features/my/ui'
import { useStore } from '../../data/store'

/** 원본 `wishlist` 5804. 탭 카운트는 배열에서 계산한다. */
export default function WishlistPage() {
  const { wishlist, tickets, reverseListings, toggleWishlist } = useStore()
  const [tab, setTab] = useState('all')
  const [editing, setEditing] = useState(false)
  useBackBarTitle(`관심 티켓 (${wishlist.length})`)
  // 원본대로 `편집`은 백바 우측 액션이다 — 본문에 같은 컨트롤을 복제하지 않는다.
  useBackBarAction(() => setEditing((v) => !v), editing)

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
          { id: 'auction', label: '역경매', count: auction.length },
          { id: 'general', label: '일반 판매', count: general.length },
        ]}
      />
      <div className="flex flex-col gap-2">
        {shown.length === 0 && <EmptyNote>찜한 티켓이 없어요.</EmptyNote>}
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
                editing ? (
                  <button
                    type="button"
                    onClick={() => toggleWishlist(ref.ticketId)}
                    className="relative z-10 ml-auto min-h-[44px] shrink-0 rounded-sm border border-line px-3 text-xs font-bold text-ink-secondary"
                  >
                    삭제<span className="sr-only"> {card.ticket.title}</span>
                  </button>
                ) : (
                  <HeartButton
                    title={card.ticket.title}
                    active
                    onToggle={() => toggleWishlist(ref.ticketId)}
                  />
                )
              }
            />
          )
        })}
      </div>
    </div>
  )
}
