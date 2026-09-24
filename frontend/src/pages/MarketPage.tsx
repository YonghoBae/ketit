import { useCallback } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { useStore } from '../data/store'
import LastcallHero from '../features/market/LastcallHero'
import ApiLastcallHero from '../features/market/ApiLastcallHero'
import PopularShelfSection from '../features/market/PopularShelfSection'
import { USE_REAL_API } from '../config/runtime'
import HomeDutchSection from '../features/home-dutch/HomeDutchSection'
import { homeDutchPreview, previewDetailPath } from '../features/home-dutch/preview'
import { homeDutchApi } from '../api/homeDutch'
import RecentListingsSection from '../features/market/RecentListingsSection'
import { loadRecentListings } from '../api/recentListings'

/**
 * 홈은 위에서부터 네 구획이다(2026-09-20 설계) — 임박 공연 → 인기 순위 → 자동인하 티켓 →
 * 신규 티켓. "지금 사야 하는 것 → 지금 인기 있는 것 → 기다리면 싸지는 것 → 방금 올라온 것"
 * 순서다. 네 구획은 각자 로드하고 각자 실패한다 — 각 구획이 자기 오류를 자기
 * 안에서 그리므로(`ErrorState`) 하나가 실패해도 나머지는 그대로 보인다.
 *
 * 인기 순위·신규 티켓은 실제 API에서만 있다. 목업에는 조회수·최신 등록순 피드를
 * 지어낼 근거가 없다 — 근거 없는 목업을 만들지 않는다는 원칙은 챗봇이 `USE_REAL_API`로
 * 라우트째 걸러진 선례(`App.tsx`의 `/search/chat`)와 같다. 게이트는 여기, 호출부에 둔다 —
 * `PopularShelfSection`은 이 스위치를 모른다. `RecentListingsSection`은 `load`가
 * `null`이면 아무것도 부르지 않는 계약이라 목업 모드에는 `null`을 준다.
 */
export default function MarketPage() {
  const { tickets } = useStore()
  const { token } = useAuth()
  // 두 매물 구획은 로그인 토큰을 실어 부른다 — 서버가 본인이 올린 매물을 뺀다(`LIST-HOME-003`).
  // 토큰이 바뀔 때만 새 함수라 로그인·로그아웃하면 다시 불러 제외가 따라온다.
  // loadRecentListings를 그대로 넘기지 않는 이유가 하나 더 있다 — 시그니처가 (limit, signal, …)이라
  // useShelf가 주는 signal이 limit 자리로 들어간다.
  const loadDutch = useCallback((signal: AbortSignal) => homeDutchApi.list(signal, undefined, undefined, token), [token])
  const loadRecent = useCallback((signal: AbortSignal) => loadRecentListings(6, signal, undefined, token), [token])

  return (
    <div className="flex flex-col gap-8 md:gap-10">
      <h1 className="sr-only">마켓</h1>
      {USE_REAL_API ? <ApiLastcallHero /> : <LastcallHero tickets={tickets} />}
      {USE_REAL_API && <div className="[contain-intrinsic-size:auto_36rem] [content-visibility:auto]"><PopularShelfSection /></div>}
      <div className="[contain-intrinsic-size:auto_32rem] [content-visibility:auto]">
        <HomeDutchSection
          load={USE_REAL_API ? loadDutch : homeDutchPreview}
          preview={!USE_REAL_API}
          detailPath={USE_REAL_API ? undefined : previewDetailPath}
        />
      </div>
      {USE_REAL_API && (
        <div className="[contain-intrinsic-size:auto_28rem] [content-visibility:auto]"><RecentListingsSection load={loadRecent} /></div>
      )}
    </div>
  )
}
