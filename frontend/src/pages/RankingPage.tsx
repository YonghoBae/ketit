import { useCallback, useState } from 'react'
import { usePerformanceGenres } from '../api/usePerformanceGenres'
import GenreRankingShelf, { type ShelfOutcome } from '../features/market/GenreRankingShelf'
import { useWishedIds } from '../features/market/wish'
import { EmptyNote } from '../features/my/ui'

/**
 * 홈의 "인기 순위" 전체보기(`/ranking`). 장르마다 `GenreRankingShelf`를 세로로 쌓는다 —
 * 각자 `usePopularShelf(genre)`를 부르고 각자 5건 미만이면 스스로 숨는다.
 *
 * `useWishedIds()`는 여기서 한 번만 부른다. 장르마다 부르면 장르 수만큼
 * `/api/performances/wished-ids`를 호출하게 된다(S15P21B105-200 최종 리뷰 I2).
 *
 * 보이는 제목은 백바(`AppShell`의 `chromeByRoute`)가 그린다 — 이 h1은 `sr-only`다.
 *
 * 지금 배포 DB는 인기 공연이 전체 3건뿐이라 어느 장르도 5건 문턱을 넘지 못한다 — 구획이
 * 하나도 안 남고 백바만 있는 빈 화면이 된다. 그 화면 자체가 답은 아니므로, 장르마다
 * `onSettled`로 결과(`content`·`empty`·`error`)를 모은다. **실패는 빈 것과 다르게
 * 취급한다** — 하나라도 `error`면 안내로 바꾸지 않고 각 선반을 그대로 그려서 그 선반의
 * `ErrorState`와 "다시 시도" 버튼이 보이게 둔다. 안내로 뭉개면 서버가 고장났는데
 * "볼 게 없다"고 거짓말하는 셈이라 사용자가 다시 시도할 이유를 잃는다. 전부 응답했고
 * 그중 실패가 하나도 없는데 전부 `empty`일 때만 안내로 바꾼다.
 */
export default function RankingPage() {
  const genres = usePerformanceGenres(true)
  const wish = useWishedIds()
  const [settled, setSettled] = useState<Record<string, ShelfOutcome>>({})

  const onSettled = useCallback((genre: string, outcome: ShelfOutcome) => {
    setSettled((current) => (current[genre] === outcome ? current : { ...current, [genre]: outcome }))
  }, [])

  const outcomes = Object.values(settled)
  const allSettled = genres.length > 0 && genres.every((genre) => genre.value in settled)
  const anyError = outcomes.some((outcome) => outcome === 'error')
  const anyContent = outcomes.some((outcome) => outcome === 'content')
  const showEmpty = allSettled && !anyError && !anyContent

  return (
    <div className="flex flex-col gap-6">
      <h1 className="sr-only">인기 순위</h1>
      {showEmpty ? (
        <EmptyNote>아직 순위에 오를 만큼 조회된 공연이 없어요</EmptyNote>
      ) : (
        genres.map((genre) => (
          <GenreRankingShelf key={genre.value} genre={genre.value} title={genre.label} wish={wish} onSettled={onSettled} />
        ))
      )}
    </div>
  )
}
