import { useEffect, useRef } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { catalogApi } from './catalog'
import { notifyPerformanceViewed } from './viewedEvents'

/**
 * 공연을 보았다는 기록(`PERF-VIEW-001`). 인기 목록과 본인의 최근 본 공연이 같은 기록을 쓴다.
 * 공연 상세와 그 공연의 매물(티켓) 상세가 부른다 — 홈 카드는 티켓 상세로 바로 가서, 공연
 * 상세만 기록하면 홈에서 본 티켓의 공연이 최근 본 공연에 남지 않았다.
 *
 * <p>비로그인은 보내지 않는다 — 서버가 회원만 기록하므로 보내도 401이다.
 *
 * <p>실패해도 아무것도 하지 않는다. 조회 기록은 보조 정보이고, 이것 때문에 상세 화면에
 * 오류를 띄우면 정작 보려던 화면을 못 본다. 같은 회원·공연의 한 시간 창 중복은 서버가
 * 판단한다. 성공하면 `notifyPerformanceViewed`로 알려 우하단 최근 본 버튼이 썸네일을 바꾼다. 화면은 한 화면에서 같은 공연을 한 번만 보낸다 — StrictMode가 effect를 두 번
 * 돌려도, 토큰이 갱신돼 다시 돌아도 요청이 늘지 않는다.
 */
export function usePerformanceViewLog(performanceId: number | null) {
  const { token } = useAuth()
  const sent = useRef<number | null>(null)
  useEffect(() => {
    if (!token || performanceId === null || sent.current === performanceId) return
    sent.current = performanceId
    void catalogApi.recordPerformanceView(token, performanceId).then(notifyPerformanceViewed, () => {})
  }, [token, performanceId])
}
