import { usePopularShelf } from '../../api/usePopularShelf'
import { usePerformanceGenres } from '../../api/usePerformanceGenres'
import { useWishedIds } from './wish'
import { ErrorState } from '../common/AsyncState'
import { PerformanceShelfSkeleton } from '../common/Skeleton'
import Button from '../common/Button'
import GenreTabs from './GenreTabs'
import { useGenreParam } from './genreParam'
import HomeShelf from './HomeShelf'
import { RankedPerformanceList } from './RankedPerformanceList'

/**
 * 인기 순위 구획(`PERF-VIEW-002`·`PERF-VIEW-005`). 홈의 두 번째 선반이다.
 *
 * 이름을 `인기 순위`로 새로 만들지 않는다 — `SearchDiscovery`가 이미 같은 데이터를 같은
 * 이름으로 그리고, 테스트 넷이 그 문자열을 잡는다. 순위 번호의 뜻은 조회수다.
 *
 * 결과가 없을 때도 제목과 장르 탭을 유지하고 안내를 표시한다.
 *
 * 고른 장르는 홈 URL의 `?genre=`에 남는다(`useGenreParam`). `history.state`가 아니라 쿼리인
 * 이유 — 홈은 이미 쿼리를 받는 화면이고(`/?lastcall=`), `MarketEntry`가 가로채는 것은
 * `lastcall=1&view=calendar` 조합뿐이며 다른 홈 구획은 `genre`를 읽지 않아 부딪힐 것이 없다.
 * `/ranking`과 같은 이름이라 두 화면이 한 규칙으로 읽힌다.
 */
export default function PopularShelfSection() {
  const genres = usePerformanceGenres(true, 'popular')
  const [genre, setGenre] = useGenreParam(genres)
  const { items, loading, error, retry } = usePopularShelf(genre)
  const wish = useWishedIds()

  // 제목과 탭은 어느 상태에서도 남는다 — 아래 자리만 바뀐다.
  const body = loading
    ? <PerformanceShelfSkeleton count={3} message="인기 순위를 불러오는 중이에요." />
    : error
      ? <ErrorState error={error} title="인기 순위를 불러오지 못했어요." action={<Button onClick={retry}>다시 시도</Button>} />
      : items.length === 0
        ? <p className="py-6 text-center text-sm text-ink-secondary">{genre ? '해당 카테고리의 인기 공연이 없어요.' : '아직 인기 공연이 없어요.'}</p>
        : undefined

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
