import { Navigate, Route, Routes } from 'react-router'
import AppShell from './AppShell/AppShell'
import AgentCreatePage from './pages/AgentCreatePage'
import AgentListPage from './pages/AgentListPage'
import MarketPage from './pages/MarketPage'
import TicketDetailPage from './pages/TicketDetailPage'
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
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
