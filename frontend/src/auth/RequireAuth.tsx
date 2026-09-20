import { Navigate, Outlet, useLocation } from 'react-router'
import { useAuth } from './AuthProvider'

export default function RequireAuth() {
  const { token, loading } = useAuth()
  const location = useLocation()
  if (loading) return <main className="auth-status" aria-live="polite">사용자 정보를 불러오는 중입니다.</main>
  if (!token) return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />
  return <Outlet />
}
