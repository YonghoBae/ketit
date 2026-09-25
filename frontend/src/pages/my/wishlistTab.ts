import { useSearchParams } from 'react-router'

/**
 * 탭은 URL이 정본이다 — 구매 관리(`?tab=`)와 같은 방식. `useState`였을 때는 `최근 본`에서
 * 공연을 봤다 뒤로 오면 `찜한 공연`으로 돌아가 스크롤도 다른 목록 위로 복원됐다.
 * 기본 탭은 쿼리를 두지 않고, 모르는 값은 기본 탭으로 읽는다.
 */
export function useWishlistTab(): ['wished' | 'viewed', (next: string) => void] {
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'viewed' ? 'viewed' : 'wished'
  return [tab, (next) => setParams(next === 'viewed' ? { tab: 'viewed' } : {}, { replace: true })]
}
