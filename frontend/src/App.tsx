import { Navigate, Route, Routes, useLocation } from 'react-router'
import RequireAuth from './auth/RequireAuth'
import AdminDisputesRoute, { AdminGate } from './features/admin-disputes/Pages'
import AdminDisputePreview from './features/admin-disputes/PreviewPage'
import ChatSearchPage from './pages/ChatSearchPage'
import AppShell from './AppShell/AppShell'
import AgentChatPage from './pages/AgentChatPage'
import AgentCreatePage from './pages/AgentCreatePage'
import ApiAgentCreatePage from './pages/ApiAgentCreatePage'
import ApiAgentListPage from './pages/ApiAgentListPage'
import AgentListPage from './pages/AgentListPage'
import AgentMatchPage from './pages/AgentMatchPage'
import ChatListPage from './pages/ChatListPage'
import ChatRoomPage from './pages/ChatRoomPage'
import CheckoutRoute from './pages/CheckoutRoute'
import OffersPage from './pages/OffersPage'
import DisputePage from './pages/DisputePage'
import DisputeDetailPage from './pages/DisputeDetailPage'
import MarketPage from './pages/MarketPage'
import LastcallPage from './pages/LastcallPage'
import RankingPage from './pages/RankingPage'
import DutchListingsPage from './pages/DutchListingsPage'
import RecentListingsPage from './pages/RecentListingsPage'
import SearchPage from './pages/SearchPage'
import ApiSearchPage from './pages/ApiSearchPage'
import ApiSellCreatePage from './pages/ApiSellCreatePage'
import MyListingsPage from './pages/MyListingsPage'
import { USE_REAL_API } from './config/runtime'
import TicketDetailPage from './pages/TicketDetailPage'
import ApiTicketDetailPage from './pages/ApiTicketDetailPage'
import PerformanceDetailRoute from './pages/PerformanceDetailRoute'
import PerformanceSyncRunsPage from './pages/PerformanceSyncRunsPage'
import TradePage from './pages/TradePage'
import AuthPage from './pages/AuthPage'
import PasswordResetPage from './pages/PasswordResetPage'
import MyHomePage from './pages/my/MyHomePage'
import PointsPage from './pages/my/PointsPage'
import MyViolationsPage from './pages/my/MyViolationsPage'
import PublicProfilePage from './pages/PublicProfilePage'
import NotificationSettingsPage from './pages/my/NotificationSettingsPage'
import NotificationsPage from './pages/NotificationsPage'
import SettlementAccountPage from './pages/my/SettlementAccountPage'
import NotFoundPage from './pages/NotFoundPage'
import PaymentMethodsPage from './pages/my/PaymentMethodsPage'
import ProfileEditPage from './pages/my/ProfileEditPage'
import PurchaseHistoryPage from './pages/my/PurchaseHistoryPage'
import ApiRecentViewedPage from './pages/my/ApiRecentViewedPage'
import RecentViewedPage from './pages/my/RecentViewedPage'
import ReviewsPage from './pages/my/ReviewsPage'
import ReviewWritePage from './pages/ReviewWritePage'
import ReviewOrdersPage from './pages/ReviewOrdersPage'
import SellerReviewsPage from './pages/SellerReviewsPage'
import SupportCenterPage from './pages/my/SupportCenterPage'
import DisputeListPage from './pages/my/DisputeListPage'
import ApiWishlistPage from './pages/my/ApiWishlistPage'
import WishlistPage from './pages/my/WishlistPage'
import ReverseAgentPage from './pages/reverse/ReverseAgentPage'
import ReverseDetailPage from './pages/reverse/ReverseDetailPage'
import ReverseSetupPage from './pages/reverse/ReverseSetupPage'

function MarketEntry() {
  const location = useLocation()
  const params = new URLSearchParams(location.search)
  if (params.get('lastcall') === '1' && params.get('view') === 'calendar') {
    const date = params.get('date')
    return <Navigate to={`/lastcall?view=calendar${date ? `&date=${encodeURIComponent(date)}` : ''}`} replace />
  }
  return <MarketPage />
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<AuthPage mode="login" />} />
      <Route path="/signup" element={<AuthPage mode="signup" />} />
      <Route path="/password-reset" element={<PasswordResetPage />} />
      <Route element={<AppShell />}>
        <Route path="/admin/disputes" element={<AdminDisputesRoute />} />
        <Route path="/admin/disputes/:disputeId" element={<AdminDisputesRoute />} />
        {!USE_REAL_API && <Route path="/design/admin-disputes" element={<AdminDisputePreview />} />}
        {!USE_REAL_API && <Route path="/design/admin-disputes/:disputeId" element={<AdminDisputePreview />} />}
        <Route path="/" element={<MarketEntry />} />
        <Route path="/lastcall" element={<LastcallPage />} />
        {/* 인기 순위 선반과 같은 근거로 실제 API에서만 연다 — 목업에는 조회수 순위를 지어낼 근거가 없다. */}
        {USE_REAL_API && <Route path="/ranking" element={<RankingPage />} />}
        {/* 홈 두 구획의 전체보기. 인기 순위와 같은 근거로 실제 API에서만 연다 — 목업에는
            조회수·최신 등록 피드를 지어낼 근거가 없고, 홈에서도 그 두 구획은 목업에 없다. */}
        {USE_REAL_API && <Route path="/dutch" element={<DutchListingsPage />} />}
        {USE_REAL_API && <Route path="/recent" element={<RecentListingsPage />} />}
        <Route path="/users/:userId/reviews" element={<SellerReviewsPage />} />
        <Route path="/users/:userId" element={<PublicProfilePage />} />

        <Route path="/tickets/:ticketId" element={USE_REAL_API ? <ApiTicketDetailPage /> : <TicketDetailPage />} />
        <Route path="/performances/:performanceId" element={<PerformanceDetailRoute />} />
        <Route path="/search" element={USE_REAL_API ? <ApiSearchPage /> : <SearchPage />} />
        {/* 챗봇은 실제 API에서만 있다. 목업에는 대화 응답을 만들 근거가 없다. */}
        {USE_REAL_API && <Route path="/search/chat" element={<ChatSearchPage />} />}
        <Route element={<RequireAuth />}>
          <Route path="/checkout/:ticketId" element={<CheckoutRoute />} />
          <Route path="/tickets/:ticketId/offers" element={<OffersPage />} />
          {/* 가격제안은 구매 관리 안으로 들어갔다. 옛 링크는 그 탭으로 보낸다. */}
          <Route path="/my/offers" element={<Navigate to="/my/purchases?tab=offers" replace />} />
          <Route path="/agents" element={USE_REAL_API ? <ApiAgentListPage /> : <AgentListPage />} />
          <Route path="/agents/new" element={USE_REAL_API ? <ApiAgentCreatePage /> : <AgentCreatePage />} />
          {/* 목업 데이터만 있는 화면. 실제 API 모드에서는 라우트를 열지 않는다 — 배포본에 예시 데이터가 보이면 안 된다(2026-09-18). */}
          {!USE_REAL_API && <Route path="/agents/new/chat" element={<AgentChatPage />} />}
          {!USE_REAL_API && <Route path="/agents/:agentId/chat" element={<AgentChatPage />} />}
          {!USE_REAL_API && <Route path="/agents/:agentId/match" element={<AgentMatchPage />} />}
          <Route path="/chat" element={<ChatListPage />} />
          <Route path="/chat/:threadId" element={<ChatRoomPage />} />
          <Route path="/trade/:orderId" element={<TradePage />} />
          <Route path="/trade/:orderId/review" element={<ReviewWritePage />} />
          <Route path="/my/reviews/write" element={<ReviewOrdersPage />} />
          <Route path="/trade/:orderId/dispute" element={<DisputePage />} />
          <Route path="/disputes/:disputeId" element={<DisputeDetailPage />} />
          <Route path="/sell" element={<ApiSellCreatePage />} />
          <Route path="/sell/:listingId/edit" element={<ApiSellCreatePage />} />
          <Route path="/my/listings" element={<MyListingsPage />} />
          {!USE_REAL_API && <Route path="/reverse/new" element={<ReverseSetupPage />} />}
          {!USE_REAL_API && <Route path="/reverse/:id" element={<ReverseAgentPage />} />}
          {!USE_REAL_API && <Route path="/reverse/listings/:id" element={<ReverseDetailPage />} />}
          <Route path="/my" element={<MyHomePage />} />
          <Route path="/my/profile" element={<ProfileEditPage />} />
          <Route path="/my/violations" element={<MyViolationsPage />} />
          <Route path="/my/accounts" element={<SettlementAccountPage />} />
          <Route path="/my/points" element={<PointsPage />} />
          <Route path="/my/wishlist" element={USE_REAL_API ? <ApiWishlistPage /> : <WishlistPage />} />
          <Route path="/my/recent" element={USE_REAL_API ? <ApiRecentViewedPage /> : <RecentViewedPage />} />
          <Route path="/my/reviews" element={<ReviewsPage />} />
          <Route path="/my/purchases" element={<PurchaseHistoryPage />} />
          {/* 판매 화면은 /my/listings 하나다. 예전 경로는 링크·북마크가 남아 있어 보낸다. */}
          <Route path="/my/sales" element={<Navigate to="/my/listings" replace />} />
          <Route path="/my/payments" element={<PaymentMethodsPage />} />
          <Route path="/my/notifications" element={<NotificationSettingsPage />} />
          <Route path="/my/support" element={<SupportCenterPage />} />
          <Route path="/my/disputes" element={<DisputeListPage />} />
          <Route path="/notifications" element={<NotificationsPage />} />
          <Route path="/admin/performance-sync-runs" element={<AdminGate><PerformanceSyncRunsPage /></AdminGate>} />
        </Route>
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
