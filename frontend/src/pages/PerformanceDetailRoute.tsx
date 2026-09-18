import { useParams } from 'react-router'
import PerformanceDetailPage from './PerformanceDetailPage'
import MockPerformanceDetailPage from './MockPerformanceDetailPage'

/**
 * `/performances/:performanceId`의 두 구현을 id 모양으로 가른다.
 *
 * 실제 카탈로그의 공연 id는 `performance.id`(BIGINT)라 항상 숫자다. 목업 모드에는 공연 축이
 * 없어 티켓 id를 슬러그로 쓰므로(`data/performances.ts`) 숫자가 아니다. 전역 스위치가 아니라
 * id 모양으로 가르는 이유는, 목업 모드에서도 숫자 id로 실제 API 화면을 띄워 계약을 확인하는
 * 테스트가 있기 때문이다.
 */
export default function PerformanceDetailRoute() {
  const { performanceId } = useParams()
  const numeric = /^\d+$/.test(performanceId ?? '')
  return numeric ? <PerformanceDetailPage /> : <MockPerformanceDetailPage />
}
