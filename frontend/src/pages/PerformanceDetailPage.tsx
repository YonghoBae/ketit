import { performanceTitle } from '../features/market/performanceTitle'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router'
import { ErrorState, LoadingState } from '../features/common/AsyncState'
import PosterImage from '../features/common/PosterImage'
import { posterImageUrl } from '../features/common/posterImageUrl'
import { EmptyNote } from '../features/my/ui'
import { usePerformanceDetail } from '../api/usePerformanceDetail'
import { usePerformanceViewLog } from '../api/usePerformanceViewLog'
import { catalogApi, genreLabel } from '../api/catalog'
import { useAuth } from '../auth/AuthProvider'
import PerformanceListings from '../features/market/PerformanceListings'
import SeatGradePicker from '../features/market/SeatGradePicker'
import { usePerformanceListings } from '../features/market/usePerformanceListings'
import { WISH_LOGIN_NOTICE } from '../features/market/wish'
import { BoltIcon, HeartIcon, SearchIcon } from '../AppShell/icons'

const dateRange = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul',
  year: 'numeric',
  month: 'long',
  day: 'numeric',
})

const sessionDate = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul',
  month: 'numeric',
  day: 'numeric',
  weekday: 'short',
})

const sessionTime = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})

function formatDate(value: string) {
  return dateRange.format(new Date(`${value}T00:00:00+09:00`))
}

export default function PerformanceDetailPage() {
  const { performanceId: rawId } = useParams()
  const performanceId = rawId && /^\d+$/.test(rawId) ? Number(rawId) : null
  const { data, loading, error, notFound } = usePerformanceDetail(performanceId)
  usePerformanceViewLog(performanceId)
  const wish = usePerformanceWish(performanceId)
  const [selectedSessionId, setSelectedSessionId] = useState<number | null>(null)
  // 회차와 같이 화면 상태로 둔다. 회차를 바꿔도 등급은 유지한다 — 등급이 사려는 좌석이고 회차는 날짜다.
  const [selectedGrade, setSelectedGrade] = useState<string | null>(null)
  const gradeEntries = useMemo(
    () => (data?.performance.seatGradeParsed ? Object.entries(data.performance.seatGradePrices) : []),
    [data],
  )
  // 등급이 둘 이상일 때만 고른다. 하나면 고를 것이 없고, 목록에 없는 값이 남아 있으면 버린다.
  const activeGrade = gradeEntries.length > 1 && gradeEntries.some(([grade]) => grade === selectedGrade) ? selectedGrade : null
  const listings = usePerformanceListings(performanceId, selectedSessionId, activeGrade)

  const selectedSession = useMemo(
    () => data?.sessions.find((session) => session.id === selectedSessionId) ?? null,
    [data, selectedSessionId],
  )

  if (performanceId === null || notFound) return <Navigate to="/" replace />
  if (loading) return <LoadingState message="공연과 회차를 불러오는 중이에요." />
  if (error || !data) {
    return <ErrorState error={error} title="공연 정보를 불러오지 못했어요." action={<Link className="inline-flex min-h-11 items-center font-bold text-brand-green" to="/">마켓으로 돌아가기</Link>} />
  }

  const { performance, sessions } = data
  const searchQuery = selectedSession
    ? `${performance.title} ${sessionDate.format(new Date(selectedSession.startsAt))} ${sessionTime.format(new Date(selectedSession.startsAt))}`
    : performance.title
  const chip = (selected: boolean) =>
    `inline-flex min-h-11 shrink-0 items-center rounded-pill border px-4 text-sm font-bold tabular-nums ${selected ? 'border-ink bg-ink text-surface' : 'border-line bg-surface text-ink'}`
  const action = 'btn btn-outline min-h-11 flex-1 gap-1.5 px-2 text-sm font-bold'

  return (
    <div className="flex flex-col gap-5">
      <h1 className="sr-only">공연 상세</h1>
      <div className="grid grid-cols-1 gap-6 md:grid-cols-[320px_1fr]">
        <div className="relative -mx-4 grid h-[268px] place-items-center overflow-hidden bg-ink md:mx-0 md:h-auto md:self-start md:rounded-md">
          {/* 티켓 상세(`ApiTicketDetailPage`)와 같은 짜임이다. 자세한 것은 그쪽 주석. */}
          {performance.posterUrl && <div aria-hidden="true" className="absolute inset-0 scale-125 bg-cover bg-center opacity-45 blur-xl" style={{ backgroundImage: `url(${posterImageUrl(performance.posterUrl, 480, 'jpeg')})` }} />}
          <PosterImage src={performance.posterUrl} alt={`${performance.title} 포스터`} width={320} height={480} className="relative aspect-[2/3] h-[236px] w-auto rounded-md bg-soft object-cover shadow-md md:h-auto md:w-full" />
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          {/* 등록 회차 수는 바로 아래 회차 줄이 보여 준다. 객석 규모가 0이면 값이 없는 것이라 적지 않는다. */}
          <header>
            {performance.genre && <p className="text-xs font-bold text-brand-green">{genreLabel(performance.genre)}</p>}
            <h2 className="mt-1 text-xl font-extrabold tracking-[-0.035em] text-balance text-ink">{performanceTitle(performance.title, performance.venueName)}</h2>
            <p className="mt-2 text-sm text-ink-secondary">
              {performance.venueName ?? '공연장 정보 없음'}
              {!!performance.seatScale && <> · <span>{performance.seatScale.toLocaleString('ko-KR')}석</span></>}
            </p>
            <p className="mt-0.5 text-sm text-ink-secondary">{formatDate(performance.startsOn)} ~ {formatDate(performance.endsOn)}</p>
          </header>

          {/* 세 행동을 한 줄에 둔다. 전체 폭 버튼 셋을 쌓았더니 첫 화면이 버튼으로 찼다.
              찜은 공연 단위다(PERF-WISH-001). 아이콘만 두었더니 있는 줄도 모르겠다는 말을 들어
              라벨을 붙인다. 비로그인에도 보이고, 누르면 로그인으로 보낸다.
              수량·구역 같은 조건은 검색이 맡는다 — 같은 필터를 두 경로에 두면 갈라진다(PERF-BROWSE-002).
              회차·좌석 등급만 공연에 종속된 축이라 아래에서 고른다. */}
          <div className="flex gap-2">
            <button type="button" aria-pressed={wish.wished} onClick={wish.toggle} className={`${action} ${wish.wished ? 'border-wish/35 bg-wish/8' : ''}`}>
              {/* 채움색은 찜 전용 빨강이다. 초록은 진행·확인 신호로 남긴다(index.css --color-wish). */}
              <HeartIcon filled={wish.wished} className={`size-4 ${wish.wished ? 'text-wish' : 'text-ink-secondary'}`} />
              {wish.wished ? '찜함' : '찜하기'}
            </button>
            <Link to={`/search?q=${encodeURIComponent(searchQuery)}`} className={action}><SearchIcon className="size-4 text-ink-secondary" />티켓 검색</Link>
            <Link to={`/agents/new?performance=${performance.id}`} className={action}><BoltIcon className="size-4 text-ink-secondary" />자동구매</Link>
          </div>
          {wish.showWishlistLink && (
            <p role="status" className="flex min-h-11 items-center justify-between gap-3 rounded-md bg-brand-green-soft px-4 text-sm text-ink-secondary">
              <span>찜한 공연에 저장했어요.</span>
              <Link to="/my/wishlist" className="shrink-0 font-extrabold text-brand-green underline underline-offset-4">
                찜 목록 보기
              </Link>
            </p>
          )}

          <section aria-labelledby="session-title" className="flex flex-col gap-2">
            <h3 id="session-title" className="text-base font-extrabold text-ink">회차</h3>
            {sessions.length ? (
              <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0" role="group" aria-label="공연 회차">
                <button type="button" aria-pressed={selectedSessionId === null} onClick={() => setSelectedSessionId(null)} className={chip(selectedSessionId === null)}>전체</button>
                {sessions.map((session) => {
                  const startsAt = new Date(session.startsAt)
                  return <button key={session.id} type="button" aria-pressed={session.id === selectedSessionId} onClick={() => setSelectedSessionId(session.id)} className={chip(session.id === selectedSessionId)}>{sessionDate.format(startsAt)} {sessionTime.format(startsAt)}</button>
                })}
              </div>
            ) : (
              <EmptyNote hint="매물이 등록되면 해당 회차가 이곳에 표시됩니다.">아직 등록된 예정 회차가 없어요</EmptyNote>
            )}
          </section>

          {/* 등급은 회차와 같이 공연에 종속된 축이라 이 경로에서 서버가 좁힌다(PERF-BROWSE-002).
              판매자가 공연 등급 목록에서 고른 값이라 매물의 seatGrade가 등급 이름과 맞는다. 예전에는
              등급별 정가를 매물 아래 읽기 전용 표로 두었는데, "좌석 선택은 왜 없냐"·"정가는 왜
              아래에 있냐"는 말을 들어 정가를 선택 행 안으로 올렸다. 등급 파싱에 실패한 공연은
              판매자가 등급을 직접 적어 이름이 맞는다는 보장이 없으므로 그리지 않는다. */}
          <SeatGradePicker grades={gradeEntries} selected={activeGrade} onSelect={setSelectedGrade} />

          <PerformanceListings performance={performance} sessionId={selectedSessionId} seatGrade={activeGrade} listings={listings} />
        </div>
      </div>
    </div>
  )
}

/**
 * 이 공연의 찜 상태(`PERF-WISH-001`).
 *
 * 하트는 누른 즉시 반응하고 실패하면 되돌린다. 서버 응답을 기다리면 두 번 눌렀을 때
 * 마지막 것만 반영된 것처럼 보이고, 실패를 무시하면 다음 진입에서 하트가 혼자 바뀌어 있다.
 *
 * 비로그인은 버튼 자체를 그리지 않는다 — 누르면 401인 버튼을 보여 줄 이유가 없다.
 */
function usePerformanceWish(performanceId: number | null) {
  const { token } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [wished, setWished] = useState(false)
  const [showWishlistLink, setShowWishlistLink] = useState(false)
  const requestId = useRef(0)

  useEffect(() => {
    if (!token || performanceId === null) return
    const controller = new AbortController()
    catalogApi.wishState(token, performanceId, controller.signal)
      .then((state) => setWished(state.wished))
      .catch(() => {})
    return () => controller.abort()
  }, [token, performanceId])

  useEffect(() => {
    if (!showWishlistLink) return
    const timer = window.setTimeout(() => setShowWishlistLink(false), 4_000)
    return () => window.clearTimeout(timer)
  }, [showWishlistLink])

  const toggle = () => {
    if (performanceId === null) return
    // 비로그인 클릭은 막지 않고 로그인으로 보낸다. 버튼을 숨기면 기능이 있다는 사실 자체가
    // 보이지 않는다 — 실제로 "찜 기능이 어디 있냐"는 말을 들었다. 로그인하면 이 공연으로 돌아온다.
    if (!token) {
      navigate('/login', { state: { from: `${location.pathname}${location.search}`, notice: WISH_LOGIN_NOTICE } })
      return
    }
    const next = !wished
    const currentRequestId = ++requestId.current
    setWished(next)
    if (!next) setShowWishlistLink(false)
    void catalogApi.wishPerformance(token, performanceId, next)
      .then(() => {
        if (requestId.current === currentRequestId && next) setShowWishlistLink(true)
      })
      .catch(() => {
        if (requestId.current !== currentRequestId) return
        setWished(!next)
        setShowWishlistLink(false)
      })
  }

  return { wished, showWishlistLink, toggle }
}
