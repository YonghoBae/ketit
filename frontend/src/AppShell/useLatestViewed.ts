import { useEffect, useState } from 'react'
import { catalogApi } from '../api/catalog'
import { onPerformanceViewed } from '../api/viewedEvents'
import { useAuth } from '../auth/AuthProvider'
import { USE_MOCK_API } from '../config/runtime'
import { useOptionalStore } from '../data/store'

export type LatestViewed = { title: string; posterUrl: string | null }

/**
 * 가장 최근 본 공연 하나 — 우하단 최근 본 버튼의 썸네일. 비로그인이거나 본 것이 없으면 `null`.
 *
 * <p>실제 API에서는 최근 본 목록(`PERF-VIEW-004`)의 첫 항목만 받는다. **화면을 옮길 때마다 받지
 * 않는다** — `AppShell`이 한 번 부르므로 로그인(토큰이 생길 때) 한 번, 그 뒤로는 조회 기록이 새로
 * 남았을 때(`onPerformanceViewed`)만 다시 받는다. 실패하면 썸네일 없이 아이콘으로 둔다 — 이 버튼
 * 때문에 오류를 띄울 이유가 없다.
 *
 * <p>목업은 스토어의 `recentlyViewed` 첫 항목을 쓴다.
 */
export default function useLatestViewed(): LatestViewed | null {
  const { token } = useAuth()
  const store = useOptionalStore()
  const [latest, setLatest] = useState<{ token: string; value: LatestViewed | null } | null>(null)
  const [version, setVersion] = useState(0)

  useEffect(() => onPerformanceViewed(() => setVersion((current) => current + 1)), [])

  useEffect(() => {
    if (USE_MOCK_API || !token) return
    const controller = new AbortController()
    catalogApi.viewedPerformances(token, 1, controller.signal)
      .then((page) => {
        const first = page.items[0]
        setLatest({ token, value: first ? { title: first.title, posterUrl: first.posterUrl } : null })
      })
      .catch(() => {})
    return () => controller.abort()
  }, [token, version])

  if (USE_MOCK_API) {
    const first = store?.recentlyViewed[0]
    const ticket = first && store.tickets.find((item) => item.id === first.ticketId)
    return ticket ? { title: ticket.title, posterUrl: ticket.poster } : null
  }
  // 로그아웃하거나 다른 계정으로 들어오면 앞 사람의 썸네일을 그리지 않는다.
  return token && latest?.token === token ? latest.value : null
}
