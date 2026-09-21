import { useState } from 'react'
import { usePopularShelf } from '../../api/usePopularShelf'
import { usePerformanceGenres } from '../../api/usePerformanceGenres'
import { useWishedIds } from './wish'
import { ErrorState } from '../common/AsyncState'
import { PerformanceShelfSkeleton } from '../common/Skeleton'
import Button from '../common/Button'
import GenreTabs from './GenreTabs'
import HomeShelf from './HomeShelf'
import { RankedPerformanceList } from './GenreRankingShelf'

/**
 * 인기 순위 구획(`PERF-VIEW-002`·`PERF-VIEW-005`). 홈의 두 번째 선반이다.
 *
 * 이름을 `인기 순위`로 새로 만들지 않는다 — `SearchDiscovery`가 이미 같은 데이터를 같은
 * 이름으로 그리고, 테스트 넷이 그 문자열을 잡는다. 순위 번호의 뜻은 조회수다.
 *
 * 장르를 고른 탭에 5건 미만이면 `usePopularShelf`가 빈 배열을 준다 — 그래도 `GenreTabs`는
 * 계속 그린다. 로딩·오류·빈 목록 분기를 탭보다 위에 두면 그 장르를 고른 사람이 다른 장르로도
 * 전체로도 돌아갈 길이 없어진다(S15P21B105-200 최종 리뷰 C1). 숨는 건 그 아래 선반 자리뿐이다.
 */
export default function PopularShelfSection() {
  const [genre, setGenre] = useState('')
  const genres = usePerformanceGenres(true)
  const { items, loading, error, retry } = usePopularShelf(genre)
  const wish = useWishedIds()

  // 제목과 탭은 어느 상태에서도 남는다 — 아래 자리만 바뀐다.
  const body = loading
    ? <PerformanceShelfSkeleton count={3} message="인기 순위를 불러오는 중이에요." />
    : error
      ? <ErrorState error={error} title="인기 순위를 불러오지 못했어요." action={<Button onClick={retry}>다시 시도</Button>} />
      : items.length === 0 ? null : undefined

  return (
    <HomeShelf
      title="인기 순위"
      to="/ranking"
      label="조회수 순 공연 목록"
      /* 이 선반은 장르 한 곳만 본다 — 고른 탭을 다시 누르면 전체로 돌아간다. */
      subheader={<GenreTabs options={genres} selected={genre} onSelect={setGenre} />}
      body={body}
    >
      <RankedPerformanceList items={items} wish={wish} />
    </HomeShelf>
  )
}
