import { useEffect, useMemo, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router'
import { won } from '../data/mockData'
import { ErrorState, LoadingState } from '../features/common/AsyncState'
import { EmptyNote } from '../features/my/ui'
import { usePerformanceDetail } from '../api/usePerformanceDetail'
import { catalogApi } from '../api/catalog'
import { useAuth } from '../auth/AuthProvider'
import PerformanceListings from '../features/market/PerformanceListings'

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
  const [selectedSessionId, setSelectedSessionId] = useState<number | null>(null)
  const [pickedGrade, setPickedGrade] = useState<string | null>(null)

  // 등급은 정가를 읽는 축일 뿐 매물을 좁히지 않는다 — 좌석 조건으로 좁히려면 검색으로 간다(PERF-BROWSE-002).
  const gradeEntries = useMemo(
    () => (data?.performance.seatGradeParsed ? Object.entries(data.performance.seatGradePrices) : []),
    [data],
  )
  const activeGrade = gradeEntries.some(([grade]) => grade === pickedGrade)
    ? pickedGrade
    : (gradeEntries[0]?.[0] ?? null)

  const selectedSession = useMemo(
    () => data?.sessions.find((session) => session.id === selectedSessionId) ?? null,
    [data, selectedSessionId],
  )

  if (performanceId === null || notFound) return <Navigate to="/" replace />
  if (loading) return <LoadingState message="공연과 회차를 불러오는 중이에요." />
  if (error || !data) {
    return <ErrorState error={error} title="공연 정보를 불러오지 못했어요." action={<Link className="inline-flex min-h-11 items-center font-bold text-green-deep" to="/">마켓으로 돌아가기</Link>} />
  }

  const { performance, sessions } = data
  const searchQuery = selectedSession
    ? `${performance.title} ${sessionDate.format(new Date(selectedSession.startsAt))} ${sessionTime.format(new Date(selectedSession.startsAt))}`
    : performance.title

  return (
    <div className="flex flex-col gap-5">
      <h1 className="sr-only text-2xl font-bold text-ink md:not-sr-only">공연 상세</h1>
      <div className="grid grid-cols-1 gap-6 md:grid-cols-[320px_1fr]">
        <div className="relative -mx-4 grid h-[268px] place-items-center overflow-hidden bg-ink md:mx-0 md:h-auto md:self-start md:rounded-md">
          {performance.posterUrl ? (
            <>
              <div aria-hidden="true" className="absolute inset-0 scale-125 bg-cover bg-center opacity-45 blur-xl" style={{ backgroundImage: `url(${performance.posterUrl})` }} />
              <img src={performance.posterUrl} alt={`${performance.title} 포스터`} width={320} height={480} className="relative aspect-[2/3] h-[236px] w-auto rounded-md object-cover shadow-md md:h-auto md:w-full" />
            </>
          ) : (
            <div className="grid aspect-[2/3] h-[236px] place-items-center rounded-md border border-line bg-soft px-6 text-center text-sm font-bold text-ink-secondary md:h-auto md:w-full">포스터 준비 중</div>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-5">
          <header>
            {performance.genre && <p className="text-xs font-bold text-green-deep">{performance.genre}</p>}
            <h2 className="mt-1 text-xl font-extrabold tracking-[-0.035em] text-ink">{performance.title}</h2>
            <p className="mt-2 text-sm text-ink-secondary">{performance.venueName ?? '공연장 정보 없음'}</p>
            <p className="mt-1 text-xs text-ink-secondary">{formatDate(performance.startsOn)} ~ {formatDate(performance.endsOn)}</p>
            <ul className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-secondary">
              <li>등록 회차 {performance.sessionCount.toLocaleString('ko-KR')}개</li>
              <li aria-hidden="true">·</li>
              <li>{performance.seatScale === null ? '객석 규모 정보 없음' : `${performance.seatScale.toLocaleString('ko-KR')}석`}</li>
            </ul>
          </header>

          <div className="grid gap-2 sm:grid-cols-2">
            {/* 좌석등급·수량 같은 조건을 더 걸려면 검색으로 간다. 공연별 목록은 회차로만 좁힌다
                — 같은 필터를 두 경로에 두면 갈라진다(PERF-BROWSE-002). */}
            <Link to={`/search?q=${encodeURIComponent(searchQuery)}`} className="flex min-h-[52px] items-center justify-center rounded-md border border-line bg-surface px-4 text-sm font-bold text-ink">조건 걸어 검색하기</Link>
            <Link to="/agents/new" className="flex min-h-[52px] items-center justify-center rounded-md border border-line bg-surface px-4 text-sm font-bold text-ink">이 공연 자동구매 설정</Link>
          </div>

          <section aria-labelledby="session-title" className="flex flex-col gap-2">
            <div className="flex items-end justify-between gap-3">
              <div><h3 id="session-title" className="text-base font-extrabold text-ink">회차 선택</h3><p className="mt-0.5 text-xs text-ink-secondary">판매자가 등록한 예정 회차만 표시해요.</p></div>
              <span className="shrink-0 text-xs font-bold text-ink-secondary">{sessions.length}개</span>
            </div>
            {sessions.length ? (
              <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:px-0" role="group" aria-label="공연 회차">
                <button type="button" aria-pressed={selectedSessionId === null} onClick={() => setSelectedSessionId(null)} className={`flex min-h-[72px] w-[112px] shrink-0 flex-col items-center justify-center rounded-md border-2 px-2 py-2 ${selectedSessionId === null ? 'border-green-deep bg-green-soft text-ink' : 'border-line bg-surface text-ink'}`}><span className="text-xs">회차</span><strong className="mt-0.5 text-base">전체</strong></button>
                {sessions.map((session) => {
                  const selected = session.id === selectedSessionId
                  const startsAt = new Date(session.startsAt)
                  return <button key={session.id} type="button" aria-pressed={selected} onClick={() => setSelectedSessionId(session.id)} className={`flex min-h-[72px] w-[112px] shrink-0 flex-col items-center justify-center rounded-md border-2 px-2 py-2 ${selected ? 'border-green-deep bg-green-soft text-ink' : 'border-line bg-surface text-ink'}`}><span className="text-xs">{sessionDate.format(startsAt)}</span><strong className="mt-0.5 text-base">{sessionTime.format(startsAt)}</strong></button>
                })}
              </div>
            ) : (
              <EmptyNote hint="매물이 등록되면 해당 회차가 이곳에 표시됩니다.">아직 등록된 예정 회차가 없어요</EmptyNote>
            )}
          </section>

          <section aria-labelledby="grade-title" className="flex flex-col gap-2">
            <h3 id="grade-title" className="text-base font-extrabold text-ink">좌석 등급</h3>
            {gradeEntries.length ? (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <div className="flex flex-wrap gap-2" role="group" aria-label="좌석 등급">
                  {gradeEntries.map(([grade]) => {
                    const selected = grade === activeGrade
                    return <button key={grade} type="button" aria-pressed={selected} onClick={() => setPickedGrade(grade)} className={`min-h-11 rounded-pill border-2 px-4 text-sm font-bold ${selected ? 'border-green-deep bg-green-soft text-ink' : 'border-line bg-surface text-ink'}`}>{grade}</button>
                  })}
                </div>
                {activeGrade !== null && (
                  <p className="ml-auto text-xs text-ink-secondary">정가 <strong className="text-base font-extrabold text-ink">{won(performance.seatGradePrices[activeGrade])}</strong></p>
                )}
              </div>
            ) : <p className="rounded-md bg-soft p-4 text-sm text-ink-secondary">좌석 등급별 정가 정보는 판매 등록 시 직접 확인해요.</p>}
          </section>

          <PerformanceListings performance={performance} sessionId={selectedSessionId} />

        </div>
      </div>
    </div>
  )
}

/**
 * 공연 상세를 열었다는 기록(`PERF-VIEW-001`). 인기 목록의 유일한 근거다.
 *
 * <p>비로그인은 보내지 않는다 — 서버가 회원만 기록하므로 보내도 401이다.
 *
 * <p>실패해도 아무것도 하지 않는다. 조회 기록은 보조 정보이고, 이것 때문에 공연 상세에
 * 오류를 띄우면 정작 보려던 화면을 못 본다. 같은 회원·공연의 한 시간 창 중복은 서버가
 * 판단하므로 화면은 들어올 때마다 그냥 보낸다.
 */
function usePerformanceViewLog(performanceId: number | null) {
  const { token } = useAuth()
  useEffect(() => {
    if (!token || performanceId === null) return
    void catalogApi.recordPerformanceView(token, performanceId).catch(() => {})
  }, [token, performanceId])
}
