import { Link } from 'react-router'
import type { LastcallItem } from '../../api/lastcall'
import { won } from '../../data/mockData'
import PosterImage from '../common/PosterImage'
import { performanceTitle } from './performanceTitle'
import TicketTear from './TicketTear'

const sessionDateFormat = new Intl.DateTimeFormat('ko-KR', {
  month: 'numeric', day: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit',
})

/**
 * 임박 공연 회차 카드. **몇 건이든 한 모양이고 항상 공연 상세로 보낸다.**
 *
 * <p>예전에는 매물이 1건이면 매물 상세로 가는 매물 카드, 여러 건이면 접힌 카드였다 — 한
 * 화면에 카드 두 모양이 섞여 있었다. 시안이 "구간 카드는 몇 장이든 한 디자인"이라고 정한
 * 것과 같은 결의 문제다. 매물 1건일 때 클릭이 한 번 늘어나는 것이 그 값이다.
 *
 * <p>`ApiListingCard`를 쓰지 않는 이유는 그것이 좌석·수량·`listingId`를 요구하고, 임박
 * 공연 응답이 그 필드를 싣지 않기 때문이다(`PERF-LAST-006` 절의 판단). 절취선과 타이포
 * 4층은 그대로 가져와 티켓 카드라는 성격을 유지한다.
 *
 * <p>가격은 `NORMAL` 최저가만 적는다. 더치 현재가는 조회 시각의 함수라 카드에 적을 수
 * 없고(`SRCH-FLT-003`), `NORMAL`이 없으면 적을 가격이 아예 없다 — 그 경우 `가격 변동 중`
 * 이라고 쓴다. 0원이나 정가로 대체하지 않는다(`PERF-BROWSE-001`).
 */
export default function LastcallSessionCard({ item }: { item: LastcallItem }) {
  // performanceTitle(title, venueName: string | null) — null을 그대로 받는다
  const title = performanceTitle(item.title, item.venueName)

  return (
    <Link
      to={`/performances/${item.performanceId}`}
      /*
        `relative`는 장식이 아니다. 이 카드에는 지금 `sr-only`가 없지만, 바로 아래 `TicketTear`가
        노치 두 개를 `position: absolute`로 그린다. 이 카드가 static이면 그 노치의 컨테이닝
        블록이 body까지 올라가고, 이 카드가 실제로 놓일 자리인 `LastcallPage`의 시각 구간
        캐러셀(`overflow-x-auto`)이 그것을 잘라내지 못해 노치가 스크롤러 밖 정지 위치에 남아
        문서 폭을 늘린다. `방금 올라온 매물` 행에서 같은 원인으로 360px 화면이 609px이 됐던
        전례가 있다(`frontend/CLAUDE.md`의 가로 스크롤러 규칙, 2026-09-22).
      */
      className="relative flex min-w-0 gap-3 rounded-md bg-surface p-3 transition-transform hover:-translate-y-0.5"
    >
      <PosterImage
        src={item.posterUrl}
        alt=""
        width={160}
        height={220}
        className="-my-3 -ml-3 w-20 shrink-0 self-stretch rounded-l-md object-cover"
      />
      <TicketTear />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-1">
          {item.dutchListingCount > 0 && (
            <span className="rounded-pill bg-orange-soft px-2 py-0.5 text-xs font-semibold">자동인하</span>
          )}
          <span className="ml-auto text-xs text-ink-secondary">
            {sessionDateFormat.format(new Date(item.sessionStartsAt))}
          </span>
        </div>
        <h3 className="truncate text-[13px] font-medium text-ink-secondary">{title}</h3>
        <p className="truncate text-xs text-ink-secondary">{item.venueName}</p>
        <div className="mt-auto">
          {item.lowestNormalPrice === null ? (
            <p className="text-[19px] font-extrabold text-ink">가격 변동 중</p>
          ) : (
            <p className="text-[19px] font-extrabold text-ink">
              {won(item.lowestNormalPrice)}<span className="ml-1 text-[11.5px] font-medium text-ink-secondary">부터</span>
            </p>
          )}
          <p className="text-[11.5px] text-ink-secondary">매물 {item.listingCount}건</p>
        </div>
      </div>
    </Link>
  )
}
