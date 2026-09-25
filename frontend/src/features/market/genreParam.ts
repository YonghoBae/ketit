import { useSearchParams } from 'react-router'
import type { GenreOption } from './GenreChips'

/**
 * 순위 장르 탭의 선택을 `?genre=`에 둔다(`/ranking`과 홈 인기 순위 선반).
 *
 * 예전에는 `useState`라 `뮤지컬`을 골라 공연을 봤다 뒤로 오면 `전체`로 돌아갔다. 목록이
 * 바뀌니 `ScrollRestoration`이 복원한 위치도 엉뚱한 공연 위에 떨어졌다. URL에 두면 뒤로가기가
 * 같은 장르·같은 목록으로 돌아와 스크롤 위치가 맞는다(`MOBILE_UI.md` — 목록 조건은 URL이 정본).
 *
 * 탭을 바꿀 때는 `replace`다. 장르를 누를 때마다 히스토리가 쌓이면 뒤로가기가 화면을 떠나지
 * 않고 장르만 거슬러 올라간다. 다른 쿼리는 건드리지 않는다 — 홈은 `?lastcall=` 같은 값도 받는다.
 *
 * **목록에 없는 값은 `전체`로 읽는다.** 단 장르 목록이 도착하기 전에는 URL 값을 그대로 믿는다 —
 * 그 사이 `전체`로 한 번 불렀다가 장르로 다시 부르면 뒤로 온 순간 `전체`가 잠깐 그려지고
 * 스크롤이 또 어긋난다. 서버는 없는 장르에 빈 목록을 주므로(`GET /api/performances/popular`)
 * 그 짧은 사이에 잘못된 값이 나가도 오류가 되지 않는다.
 */
export function useGenreParam(options: GenreOption[]): [string, (genre: string) => void] {
  const [params, setParams] = useSearchParams()
  const requested = params.get('genre') ?? ''
  const genre = options.length === 0 || options.some((option) => option.value === requested) ? requested : ''
  const setGenre = (next: string) =>
    setParams((current) => {
      const updated = new URLSearchParams(current)
      if (next) updated.set('genre', next)
      else updated.delete('genre')
      return updated
    }, { replace: true })
  return [genre, setGenre]
}
