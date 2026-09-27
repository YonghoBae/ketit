import { useBackBarTitle } from '../../AppShell/backBarTitle'
import { refCard } from '../../features/my/derive'
import { DealCard, EmptyNote, HeartButton, TabBar } from '../../features/my/ui'
import { useStore } from '../../data/store'
import { ClearViewedButton, RemoveViewedButton } from '../../features/market/RecentViewedControls'
import { useWishlistTab } from './wishlistTab'

/**
 * 원본 `wishlist` 5804. 탭 카운트는 배열에서 계산한다.
 *
 * <p>탭이 `자동인하 / 일반 판매`에서 `찜한 티켓 / 최근 본`으로 바뀌었다. 앞의 축은 찜의
 * 단위가 매물이라는 전제에서 나온 것인데 찜은 공연 단위라 성립하지 않는다(`PERF-WISH-001`).
 * 실제 화면(`ApiWishlistPage`)과 같은 축으로 맞춘다.
 */
export default function WishlistPage() {
  const { wishlist, recentlyViewed, tickets, reverseListings, toggleWishlist, clearRecentlyViewed, removeRecentlyViewed } = useStore()
  // 탭은 실제 화면과 같이 `?tab=viewed`에 둔다.
  const [tab, setTab] = useWishlistTab()
  useBackBarTitle(tab === 'wished' ? `찜한 공연 (${wishlist.length})` : `최근 본 공연 (${recentlyViewed.length})`)

  const shown = tab === 'wished' ? wishlist : recentlyViewed

  return (
    <div>
      <h1 className="sr-only">찜한 공연</h1>
      <TabBar
        active={tab}
        onSelect={setTab}
        tabs={[
          { id: 'wished', label: '찜한 공연', count: wishlist.length },
          { id: 'viewed', label: '최근 본', count: recentlyViewed.length },
        ]}
      />
      {tab === 'viewed' && recentlyViewed.length > 0 && <ClearViewedButton onConfirm={clearRecentlyViewed} />}
      <div className="grid gap-4 md:grid-cols-2">
        {shown.length === 0 && <EmptyNote action={{ label: '매물 둘러보기', to: '/' }}>{tab === 'wished' ? '찜한 공연이 없어요' : '최근 본 공연이 없어요'}</EmptyNote>}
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
                <span className="flex">
                  <HeartButton
                    title={card.ticket.title}
                    active={wishlist.some((item) => item.ticketId === ref.ticketId)}
                    onToggle={() => toggleWishlist(ref.ticketId)}
                  />
                  {tab === 'viewed' && (
                    <RemoveViewedButton title={card.ticket.title} onRemove={() => removeRecentlyViewed(ref.id)} />
                  )}
                </span>
              }
            />
          )
        })}
      </div>
    </div>
  )
}
