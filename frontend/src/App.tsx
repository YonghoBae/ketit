import { Navigate, Route, Routes } from 'react-router'
import AppShell from './AppShell/AppShell'
import AgentCreatePage from './pages/AgentCreatePage'
import AgentListPage from './pages/AgentListPage'
import MarketPage from './pages/MarketPage'
import TicketDetailPage from './pages/TicketDetailPage'
import StubPage from './pages/StubPage'
import TradePage from './pages/TradePage'

export default function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route path="/" element={<MarketPage />} />
        <Route path="/tickets/:ticketId" element={<TicketDetailPage />} />
        <Route path="/agents" element={<AgentListPage />} />
        <Route path="/agents/new" element={<AgentCreatePage />} />
        <Route path="/trade/:orderId" element={<TradePage />} />
        <Route path="/search" element={<MarketPage />} />
        <Route
          path="/chat"
          element={
            <StubPage
              title="채팅"
              note="구매자와 판매자의 채팅 화면은 다음 단계에서 추가됩니다. 지금은 거래 진행 화면에서 안내 문구로 대신하고 있어요."
            />
          }
        />
        <Route
          path="/my"
          element={
            <StubPage
              title="MY"
              note="내 거래·판매 내역과 프로필 화면은 다음 단계에서 추가됩니다. 아직 이관되지 않은 화면이에요."
            />
          }
        />
        <Route
          path="/sell"
          element={
            <StubPage
              title="판매 등록"
              note="티켓 판매 등록 화면은 다음 단계에서 추가됩니다. 현재 프로토타입은 구매 흐름만 담고 있어요."
            />
          }
        />
        <Route
          path="/notifications"
          element={
            <StubPage
              title="알림"
              note="알림함은 다음 단계에서 추가됩니다. 예약구매 체결 알림도 그때 함께 들어와요."
            />
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
