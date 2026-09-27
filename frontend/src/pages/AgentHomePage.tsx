import { Link, Navigate, useLocation } from 'react-router'
import { USE_REAL_API } from '../config/runtime'
import { buttonClass } from '../features/common/buttonStyles'
import ApiAgentListPage from './ApiAgentListPage'
import AgentListPage from './AgentListPage'

export default function AgentHomePage() {
  const location = useLocation()
  if (new URLSearchParams(location.search).has('listing')) {
    return <Navigate to={'/agents/new' + location.search} replace state={location.state} />
  }
  return <div className="grid min-w-0 gap-4">
    <h1 className="sr-only">자동구매</h1>
    {USE_REAL_API ? <ApiAgentListPage showCreateAction /> : <>
      <div className="flex justify-end"><Link to="/agents/new" className={buttonClass('accent')}>+ 자동구매</Link></div>
      <AgentListPage />
    </>}
  </div>
}
