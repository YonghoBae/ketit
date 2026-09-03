import { useEffect, useState } from 'react'
import { catalogApi } from './catalog'
import { ApiError } from './client'
import type { PerformanceDetail, PerformanceSession } from './types'

export type PerformanceDetailData = {
  performance: PerformanceDetail
  sessions: PerformanceSession[]
}

type State = {
  data: PerformanceDetailData | null
  loading: boolean
  error: Error | null
  notFound: boolean
}

async function loadAllSessions(performanceId: number) {
  const sessions: PerformanceSession[] = []
  let cursor: string | undefined

  do {
    const page = await catalogApi.sessions(performanceId, cursor)
    sessions.push(...page.items)
    cursor = page.hasNext && page.nextCursor ? page.nextCursor : undefined
  } while (cursor)

  return sessions
}

export function usePerformanceDetail(performanceId: number | null): State {
  const [state, setState] = useState<State>({
    data: null,
    loading: performanceId !== null,
    error: null,
    notFound: false,
  })

  useEffect(() => {
    if (performanceId === null) return
    let active = true

    const load = async () => {
      setState({ data: null, loading: true, error: null, notFound: false })
      try {
        const [performance, sessions] = await Promise.all([
          catalogApi.performance(performanceId),
          loadAllSessions(performanceId),
        ])
        if (active) {
          setState({ data: { performance, sessions }, loading: false, error: null, notFound: false })
        }
      } catch (error) {
        if (!active) return
        setState({
          data: null,
          loading: false,
          error: error instanceof Error ? error : new Error('공연 정보를 불러오지 못했습니다.'),
          notFound: error instanceof ApiError && error.status === 404,
        })
      }
    }

    void load()
    return () => { active = false }
  }, [performanceId])

  return state
}
