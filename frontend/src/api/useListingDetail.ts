import { useCallback, useEffect, useState } from 'react'
import { catalogApi } from './catalog'
import { ApiError } from './client'
import { listingApi } from './commerce'
import type { ListingDetail, PerformanceDetail } from './types'

export type ListingDetailData = { listing: ListingDetail; performance: PerformanceDetail }

type State = { data: ListingDetailData | null; loading: boolean; error: Error | null; notFound: boolean }

/** 화면이 낡았다는 것을 서버가 알려준 뒤(가격 변경·매물 선점) 다시 읽기 위한 것이다. */
export type ListingDetailState = State & { reload: () => void }

export function useListingDetail(listingId: number | null, token?: string | null, enabled = true): ListingDetailState {
  const [state, setState] = useState<State>({ data: null, loading: enabled, error: null, notFound: false })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!enabled || listingId === null) return
    let active = true
    const load = async () => {
      setState({ data: null, loading: true, error: null, notFound: false })
      try {
        const listing = await listingApi.detail(listingId, token)
        const performance = await catalogApi.performance(listing.performanceId)
        if (active) setState({ data: { listing, performance }, loading: false, error: null, notFound: false })
      } catch (error) {
        if (!active) return
        setState({
          data: null,
          loading: false,
          error: error instanceof Error ? error : new Error('티켓 정보를 불러오지 못했습니다.'),
          notFound: error instanceof ApiError && error.status === 404,
        })
      }
    }
    void load()
    return () => { active = false }
  }, [attempt, enabled, listingId, token])

  return { ...state, reload: useCallback(() => setAttempt((value) => value + 1), []) }
}
