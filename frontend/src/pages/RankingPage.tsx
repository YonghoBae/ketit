import { usePerformanceGenres } from '../api/usePerformanceGenres'
import { usePopularShelf } from '../api/usePopularShelf'
import { useWishedIds } from '../features/market/wish'
import GenreTabs from '../features/market/GenreTabs'
import { useGenreParam } from '../features/market/genreParam'
import RankingRow from '../features/market/RankingRow'
import { ErrorState } from '../features/common/AsyncState'
import { ListingListSkeleton } from '../features/common/Skeleton'
import Button from '../features/common/Button'
import { EmptyNote } from '../features/my/ui'

/**
 * 홈의 "인기 순위" 전체보기(`/ranking`). **번호가 이어지는 한 줄 목록이다**(2026-09-23).
 *
 * 예전에는 장르마다 선반을 세로로 쌓았다. 그 짜임에는 문제가 넷이었다.
 *
 * 1. **순위인데 1위가 여러 개였다.** 장르마다 번호가 1부터 다시 시작해, 화면 제목은
 *    `인기 순위`인데 전체에서 무엇이 1위인지 알 수 없었다. 홈 선반은 전체 순위 1~N을
 *    보여주므로 `전체보기`로 들어오면 오히려 정보가 줄었다.
 * 2. **격자가 데이터 얇음을 증폭했다.** 장르당 1~3건인데 2열 격자라 1건인 장르는 오른쪽
 *    절반이 통째로 비었고, 그 패턴이 장르 수만큼 반복됐다.
 * 3. **장르 제목이 홈 구획 제목과 같은 26px였다.** 한 화면에 그 크기가 6~10개 쌓이면
 *    위계가 사라지고 백바 제목보다 커 보인다.
 * 4. **장르마다 순위를 따로 불렀다.** 장르 수만큼(약 10회) 호출하고 대부분 1건짜리였다.
 *
 * 지금은 `GenreTabs` 하나와 `usePopularShelf(genre)` 한 번이다. 탭으로 좁혀도 번호는 그
 * 목록 안에서 1..N으로 이어진다.
 *
 * 장르 목록은 `PERF-VIEW-006` 기준이라 **뜨는 탭마다 결과가 있다.** 그래서 "장르는 있는데
 * 전부 비었다"를 따로 다루던 `onSettled` 집계가 필요 없어졌다.
 *
 * 고른 장르는 `?genre=`에 남는다(`useGenreParam`) — 공연을 봤다 뒤로 와도 같은 장르다.
 *
 * 보이는 제목은 백바(`AppShell`의 `chromeByRoute`)가 그린다 — 이 h1은 `sr-only`다.
 */
export default function RankingPage() {
  const genres = usePerformanceGenres(true, 'popular')
  const [genre, setGenre] = useGenreParam(genres)
  const { items, loading, error, retry } = usePopularShelf(genre)
  const wish = useWishedIds()

  return (
    <div className="flex flex-col gap-4">
      <h1 className="sr-only">인기 순위</h1>
      {/* 제목과 탭은 어느 상태에서도 남는다 — 아래 자리만 바뀐다. 실패했을 때 탭까지
          사라지면 다른 장르로 돌아갈 길이 없다(S15P21B105-200 최종 리뷰 C1). */}
      <GenreTabs options={genres} selected={genre} onSelect={setGenre} />
      {loading ? (
        <ListingListSkeleton count={6} message="인기 순위를 불러오는 중이에요." layout="list" />
      ) : error ? (
        /* 실패를 빈 것과 같이 취급하지 않는다 — 서버가 고장났는데 "볼 게 없다"고 말하면
           사용자가 다시 시도할 이유를 잃는다. */
        <ErrorState error={error} title="인기 순위를 불러오지 못했어요." action={<Button onClick={retry}>다시 시도</Button>} />
      ) : items.length === 0 ? (
        <EmptyNote>{genre ? '이 장르에는 아직 순위에 오를 만큼 조회된 공연이 없어요' : '아직 순위에 오를 만큼 조회된 공연이 없어요'}</EmptyNote>
      ) : (
        <ol aria-label="조회수 순 공연 목록" className="flex min-w-0 flex-col gap-3">
          {items.map((item, index) => (
            <RankingRow key={item.performanceId} rank={index + 1} item={item} wish={wish} />
          ))}
        </ol>
      )}
    </div>
  )
}
