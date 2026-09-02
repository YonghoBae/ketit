import { useBackBarAction, useBackBarTitle } from '../../AppShell/backBarTitle'
import { refCard } from '../../features/my/derive'
import { DealCard, EmptyNote, HeartButton } from '../../features/my/ui'
import { useStore } from '../../data/store'

/** 원본 `recent-viewed` 5354. 우측 `전체 삭제`는 백바 액션이고 핸들러만 여기서 준다. */
export default function RecentViewedPage() {
  const { recentlyViewed, wishlist, tickets, reverseListings, toggleWishlist, clearRecentlyViewed } =
    useStore()
  useBackBarTitle(`최근 본 티켓 (${recentlyViewed.length})`)
  useBackBarAction(clearRecentlyViewed)

  return (
    <div>
      <h1 className="sr-only">최근 본 티켓</h1>
      <div className="flex flex-col gap-2">
        {recentlyViewed.length === 0 && <EmptyNote>최근 본 티켓이 없어요.</EmptyNote>}
        {recentlyViewed.map((ref) => {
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
                  active={wishlist.some((w) => w.ticketId === ref.ticketId)}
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
