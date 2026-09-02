import { Navigate, Route, Routes } from 'react-router'
import AppShell from './AppShell/AppShell'
import AgentChatPage from './pages/AgentChatPage'
import AgentCreatePage from './pages/AgentCreatePage'
import AgentListPage from './pages/AgentListPage'
import AgentMatchPage from './pages/AgentMatchPage'
import ChatListPage from './pages/ChatListPage'
import ChatRoomPage from './pages/ChatRoomPage'
import CheckoutPage from './pages/CheckoutPage'
import DisputePage from './pages/DisputePage'
import MarketPage from './pages/MarketPage'
import SearchPage from './pages/SearchPage'
import SellCreatePage from './pages/SellCreatePage'
import StubPage from './pages/StubPage'
import TicketDetailPage from './pages/TicketDetailPage'
import TradePage from './pages/TradePage'
import AddressManagePage from './pages/my/AddressManagePage'
import MyHomePage from './pages/my/MyHomePage'
import NotificationSettingsPage from './pages/my/NotificationSettingsPage'
import PaymentMethodsPage from './pages/my/PaymentMethodsPage'
import ProfileEditPage from './pages/my/ProfileEditPage'
import PurchaseHistoryPage from './pages/my/PurchaseHistoryPage'
import RecentViewedPage from './pages/my/RecentViewedPage'
import ReviewsPage from './pages/my/ReviewsPage'
import SalesHistoryPage from './pages/my/SalesHistoryPage'
import SupportCenterPage from './pages/my/SupportCenterPage'
import WishlistPage from './pages/my/WishlistPage'
import ReverseAgentPage from './pages/reverse/ReverseAgentPage'
import ReverseDetailPage from './pages/reverse/ReverseDetailPage'
import ReverseSetupPage from './pages/reverse/ReverseSetupPage'

export default function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route path="/" element={<MarketPage />} />
        <Route path="/tickets/:ticketId" element={<TicketDetailPage />} />
        <Route path="/checkout/:ticketId" element={<CheckoutPage />} />
        {/* 웨이브 D가 전용 검색 화면으로 교체한다. 그때까지 마켓 홈 재사용. */}
        <Route path="/search" element={<SearchPage />} />

        <Route path="/agents" element={<AgentListPage />} />
        <Route path="/agents/new" element={<AgentCreatePage />} />
        <Route path="/agents/new/chat" element={<AgentChatPage />} />
        <Route path="/agents/:agentId/chat" element={<AgentChatPage />} />
        <Route path="/agents/:agentId/match" element={<AgentMatchPage />} />

        <Route path="/chat" element={<ChatListPage />} />
        <Route path="/chat/:threadId" element={<ChatRoomPage />} />

        <Route path="/trade/:orderId" element={<TradePage />} />
        <Route path="/trade/:orderId/dispute" element={<DisputePage />} />

        <Route path="/sell" element={<SellCreatePage />} />
        <Route path="/reverse/new" element={<ReverseSetupPage />} />
        <Route path="/reverse/:id" element={<ReverseAgentPage />} />
        <Route path="/reverse/listings/:id" element={<ReverseDetailPage />} />

        <Route path="/my" element={<MyHomePage />} />
        <Route path="/my/profile" element={<ProfileEditPage />} />
        <Route path="/my/wishlist" element={<WishlistPage />} />
        <Route path="/my/recent" element={<RecentViewedPage />} />
        <Route path="/my/reviews" element={<ReviewsPage />} />
        <Route path="/my/purchases" element={<PurchaseHistoryPage />} />
        <Route path="/my/sales" element={<SalesHistoryPage />} />
        <Route path="/my/addresses" element={<AddressManagePage />} />
        <Route path="/my/payments" element={<PaymentMethodsPage />} />
        <Route path="/my/notifications" element={<NotificationSettingsPage />} />
        <Route path="/my/support" element={<SupportCenterPage />} />

        <Route
          path="/notifications"
          element={
            <StubPage
              title="알림"
              note="알림함은 다음 단계에서 추가됩니다. 예약구매 체결 알림도 그때 함께 들어와요."
            />
          }
        />
        {/* 원본 백바 우측의 `···`·공유는 동작이 없는 버튼이다. 죽은 컨트롤을 그리는 대신
            `/notifications`와 같은 스텁으로 보내 아직 없는 기능임을 화면이 직접 말한다. */}
        <Route
          path="/more"
          element={
            <StubPage
              title="더보기"
              note="공유 · 신고 · 차단 같은 부가 메뉴는 다음 단계에서 추가됩니다. 지금은 아직 동작하지 않아요."
            />
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
