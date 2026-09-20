import { useBackBarTitle } from '../../AppShell/backBarTitle'
import { refCard } from '../../features/my/derive'
import { DealCard, EmptyNote, HeartButton } from '../../features/my/ui'
import { useStore } from '../../data/store'

/** 원본 `recent-viewed` 5354. 우측 `전체 삭제`는 원본에서 동작이 없어 본문에 둔다. */
export default function RecentViewedPage() {
  const { recentlyViewed, wishlist, tickets, reverseListings, toggleWishlist, clearRecentlyViewed } =
    useStore()
  useBackBarTitle(`최근 본 티켓 (${recentlyViewed.length})`)

  return (
    <div>
      <h1 className="sr-only">최근 본 티켓</h1>
      <div className="mb-3 flex justify-end">
        <button
          type="button"
          onClick={clearRecentlyViewed}
          disabled={recentlyViewed.length === 0}
          className="min-h-[44px] px-2 text-sm font-semibold text-ink-secondary disabled:opacity-50"
        >
          전체 삭제
        </button>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {recentlyViewed.length === 0 && <EmptyNote action={{ label: '매물 둘러보기', to: '/' }}>최근 본 티켓이 없어요</EmptyNote>}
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
