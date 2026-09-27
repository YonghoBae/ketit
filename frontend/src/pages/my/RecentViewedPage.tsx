import { useBackBarTitle } from '../../AppShell/backBarTitle'
import { refCard } from '../../features/my/derive'
import { DealCard, EmptyNote, HeartButton } from '../../features/my/ui'
import { useStore } from '../../data/store'
import { ClearViewedButton, RemoveViewedButton } from '../../features/market/RecentViewedControls'

/**
 * 원본 `recent-viewed` 5354. 목업 경로다 — 행의 ×와 목록 위 `전체 삭제`는 실제 화면과 같은
 * 부품(`RecentViewedControls`)이고 스토어에서만 지운다(`PERF-VIEW-008`).
 */
export default function RecentViewedPage() {
  const { recentlyViewed, wishlist, tickets, reverseListings, toggleWishlist, clearRecentlyViewed, removeRecentlyViewed } =
    useStore()
  useBackBarTitle(`최근 본 티켓 (${recentlyViewed.length})`)

  return (
    <div>
      <h1 className="sr-only">최근 본 티켓</h1>
      {recentlyViewed.length > 0 && <ClearViewedButton onConfirm={clearRecentlyViewed} />}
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
                <span className="flex">
                  <HeartButton
                    title={card.ticket.title}
                    active={wishlist.some((w) => w.ticketId === ref.ticketId)}
                    onToggle={() => toggleWishlist(ref.ticketId)}
                  />
                  <RemoveViewedButton title={card.ticket.title} onRemove={() => removeRecentlyViewed(ref.id)} />
                </span>
              }
            />
          )
        })}
      </div>
    </div>
  )
}
