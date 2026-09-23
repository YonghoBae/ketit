import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { catalogApi } from '../api/catalog'
import { mutationKey, type MutationKey } from '../api/client'
import { listingApi, tradeApi, type PaymentMethod } from '../api/commerce'
import type { ListingDetail, PerformanceSummary } from '../api/types'
import { won } from '../data/mockData'
import { useAuth } from '../auth/AuthProvider'
import Button from '../features/common/Button'
import { ErrorState, FieldErrors, LoadingState } from '../features/common/AsyncState'
import ChoiceChips from '../features/common/ChoiceChips'
import { recordAt } from '../features/common/datetime'
import OptionPicker from '../features/common/OptionPicker'
import SearchField from '../features/market/SearchField'
import { ShowCard } from '../features/sell/sellControls'

const inputClass = 'min-h-[44px] w-full min-w-0 rounded-md border border-line bg-surface px-3 text-base text-ink'
// 미리보기용. 지금 고른 대기 시간이면 언제 만료되는지 보여 준다.
const expiryDate = (minutes: number) => new Date(Math.floor(Date.now() / 60_000) * 60_000 + minutes * 60_000)

const seatTypeOptions = [['', '제한 없음'], ['RESERVED', '지정석'], ['STANDING', '스탠딩']] as const
type SeatType = typeof seatTypeOptions[number][0]

const waitOptions = [['10', '10분'], ['30', '30분'], ['60', '1시간'], ['180', '3시간']] as const

const sessionTime = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', weekday: 'short', hour: 'numeric', minute: '2-digit',
})

/** 매물에서 옮겨 올 좌석 조건. 구역(`zone`)은 에이전트 조건이 아니라 싣지 않는다(`ZONE_NOT_A_CONDITION`). */
function seatConditions(listing: ListingDetail) {
  return {
    sessionId: listing.sessionId,
    seatGrades: [listing.seatGrade],
    floors: listing.seatType === 'RESERVED' && listing.floor !== null ? [listing.floor] : [],
  }
}

function seatSummary(listing: ListingDetail) {
  return [
    sessionTime.format(new Date(listing.sessionStartsAt)),
    listing.seatGrade,
    listing.seatType === 'RESERVED' && listing.floor !== null ? `${listing.floor}층` : '',
    `${listing.quantity}매`,
  ].filter(Boolean).join(' · ')
}

export default function ApiAgentCreatePage() {
  const { token } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  // 티켓 상세의 `원하는 가격이 되면 자동구매`에서 들어온 경우(`/agents?listing=`). 그 매물의 조건을
  // 미리 채운다. `/agents/new`로 오면 리다이렉트가 쿼리를 버리므로 상세는 `/agents`를 직접 가리킨다.
  const sourceId = /^\d+$/.test(params.get('listing') ?? '') ? Number(params.get('listing')) : null
  const [source, setSource] = useState<ListingDetail | null>(null)
  const [sameSeat, setSameSeat] = useState(true)
  const [performances, setPerformances] = useState<PerformanceSummary[]>([])
  const [picked, setPicked] = useState<PerformanceSummary | null>(null)
  const [query, setQuery] = useState('')
  const [searchedQuery, setSearchedQuery] = useState('')
  const [cursor, setCursor] = useState<string | null>(null)
  const [searching, setSearching] = useState(false)
  const [methods, setMethods] = useState<PaymentMethod[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<unknown>(null)
  const [saving, setSaving] = useState(false)
  const [performanceId, setPerformanceId] = useState('')
  const [paymentMethodId, setPaymentMethodId] = useState('')
  const [maxUnitPrice, setMaxUnitPrice] = useState('')
  const [quantity, setQuantity] = useState('1')
  const [waitMinutes, setWaitMinutes] = useState('60')
  const [seatType, setSeatType] = useState<SeatType>('')
  const [adjacentOnly, setAdjacentOnly] = useState(false)

  useEffect(() => {
    let active = true
    if (!token) return
    // 공연을 미리 받아 두지 않는다. 2,700건이 넘어 select에 다 넣을 수 없고, 앞의 100건만
    // 넣으면 나머지는 고를 방법이 아예 없다. 판매 등록과 같은 q 검색으로 찾는다.
    // 매물을 못 읽어도 빈 폼으로 등록은 할 수 있어야 한다 — 미리 채우기는 편의라 실패를 삼킨다.
    const loadSource = async () => {
      if (sourceId === null) return null
      try {
        const listing = await listingApi.detail(sourceId, token)
        return { listing, performance: await catalogApi.performance(listing.performanceId) }
      } catch {
        return null
      }
    }
    Promise.all([tradeApi.paymentMethods(token), loadSource()])
      .then(([methodPage, prefill]) => {
        if (!active) return
        setMethods(methodPage.items.filter((method) => method.status === 'ACTIVE' && method.revocation === 'NONE'))
        if (prefill) {
          setSource(prefill.listing)
          setPicked(prefill.performance); setPerformanceId(String(prefill.performance.id))
          setQuantity(String(prefill.listing.quantity))
          setSeatType(prefill.listing.seatType)
        }
      })
      .catch((cause) => { if (active) setError(cause) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [token, sourceId])

  const searchRequest = useRef(0)
  useEffect(() => () => { searchRequest.current++ }, [])

  const search = async (more: boolean, term = searchedQuery) => {
    const request = ++searchRequest.current
    setSearching(true)
    try {
      const page = await catalogApi.performances({ q: term, limit: 20, ...(more && cursor ? { cursor } : {}) })
      if (request !== searchRequest.current) return
      setPerformances((current) => more
        ? [...current, ...page.items.filter((item) => !current.some((old) => old.id === item.id))]
        : page.items)
      setCursor(page.nextCursor); setSearchedQuery(term)
    } catch (cause) {
      if (request === searchRequest.current) setError(cause)
    } finally {
      if (request === searchRequest.current) setSearching(false)
    }
  }

  // 판매 등록과 같은 300ms 지연. 고른 뒤에는 다시 검색하지 않는다.
  useEffect(() => {
    const term = query.trim()
    if (!term || picked) return
    const timer = setTimeout(() => void search(false, term), 300)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, picked])

  const pick = (performance: PerformanceSummary) => {
    setPicked(performance); setPerformanceId(String(performance.id))
    setPerformances([]); setCursor(null)
  }
  const unpick = () => {
    setPicked(null); setPerformanceId('')
    setQuery(''); setSearchedQuery(''); setPerformances([]); setCursor(null)
  }

  const createKey = useRef<MutationKey>(null)
  // 만료 기준 시각을 createKey와 같은 수명으로 고정한다. 제출할 때마다 `Date.now()`를 읽으면
  // 재시도가 분 경계를 넘는 순간 `expiresAt`이 달라지고, 본문 지문이 달라지니 mutationKey가
  // 새 멱등키를 뽑는다 — 첫 POST가 서버엔 닿고 응답만 유실됐다면 자동구매가 두 건 생긴다.
  const expiryBase = useRef<number | null>(null)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!token) return
    if (!performanceId) { setError(new Error('구매할 공연을 선택해주세요.')); return }
    setSaving(true); setError(null)
    try {
      expiryBase.current ??= Math.floor(Date.now() / 60_000) * 60_000
      const body = {
        performanceId: Number(performanceId), sessionId: null as number | null,
        maxUnitPrice: Number(maxUnitPrice), quantity: Number(quantity),
        paymentMethodId: Number(paymentMethodId), seatType: seatType ? seatType as 'RESERVED' | 'STANDING' : null,
        seatGrades: [] as string[], floors: [] as number[], maxFrontNumber: null,
        adjacentOnly: seatType === 'RESERVED' && Number(quantity) >= 2 && adjacentOnly,
        deliveryMethods: [], minSellerReviewScore: null,
        expiresAt: new Date(expiryBase.current + Number(waitMinutes) * 60_000).toISOString(),
        // 매물 조건은 공연이 그대로일 때만 싣는다. 공연을 바꿨는데 다른 공연의 회차를 보내면 422다.
        ...(source && sameSeat && Number(performanceId) === source.performanceId ? seatConditions(source) : {}),
      }
      // 결과를 모르는 재시도가 자동구매를 두 건 만들지 않도록 같은 본문엔 같은 키를 쓴다.
      // 대기 시간을 바꾸면 본문이 달라져 새 키가 나온다 — 다른 요청이니 그게 맞다.
      await tradeApi.createAutomaticPurchase(token, body, mutationKey(createKey, body))
      // 목록은 이제 구매 관리의 자동구매 탭에 산다 — /agents는 등록 전용이라 그대로 두면
      // 방금 만든 걸 못 본다.
      navigate('/my/purchases?tab=agents', { replace: true, state: { notice: '자동구매를 등록했습니다.' } })
    } catch (cause) { setError(cause) } finally { setSaving(false) }
  }

  const usingSource = !!source && Number(performanceId) === source.performanceId
  // 지금 가격 이상이면 등록 직후 즉시 탐색(AP-MATCH-001)이 바로 산다. 모르고 누르면 기다리려던 사람이 바로 결제된다.
  const buysNow = usingSource && Number(maxUnitPrice) >= source.currentUnitPrice

  if (loading) return <LoadingState message="등록 정보를 불러오는 중이에요." />
  return <div className="grid w-full min-w-0 gap-5">
    <h1 className="sr-only">자동구매 등록</h1>
    {error !== null && <><ErrorState error={error} /><FieldErrors error={error} /></>}
    {methods.length === 0 ? <div className="rounded-md bg-surface p-5"><p className="font-bold">사용 가능한 자동결제 카드가 없습니다.</p><Button className="mt-3" onClick={() => navigate('/my/payments')}>결제수단 등록하기</Button></div> :
    <form onSubmit={submit} className="grid min-w-0 gap-4 rounded-md bg-surface p-5 shadow-sm">
      <fieldset className="grid min-w-0 gap-2">
        <legend className="mb-1.5 text-sm font-semibold">공연</legend>
        {picked
          ? <>
              <ShowCard show={picked} selected action={<span className="sr-only">선택됨</span>} />
              {/* 자동구매는 매물 하나를 지정하지 않는다(POST /api/automatic-purchases에 listingId가 없다).
                  그래서 "이 티켓"이 아니라 "이 티켓과 같은 조건"이라고 말한다 — 같은 조건의 다른 매물이
                  먼저 오면 그것을 산다. */}
              {usingSource && <label className="flex min-h-[44px] items-start gap-2.5 rounded-md bg-soft p-3">
                <input type="checkbox" className="mt-1" checked={sameSeat} onChange={(event) => setSameSeat(event.target.checked)} />
                <span className="min-w-0"><span className="block text-sm font-semibold text-ink">이 티켓과 같은 좌석 조건으로 찾기</span><span className="block text-xs text-ink-secondary">{seatSummary(source)}</span></span>
              </label>}
              <Button variant="secondary" type="button" onClick={unpick}>다른 공연 고르기</Button>
            </>
          : <>
              <SearchField value={query} onChange={setQuery} placeholder="공연명, 아티스트" label="공연 검색" maxLength={100} />
              {!query.trim() && <p className="text-sm text-ink-secondary">사고 싶은 공연을 검색해 선택하세요.</p>}
              {searching && performances.length === 0 && <LoadingState message="공연을 찾고 있어요." />}
              {!searching && searchedQuery && performances.length === 0
                && <p role="status" className="text-sm text-ink-secondary">'{searchedQuery}' 검색 결과가 없어요. 공연명이나 아티스트로 다시 찾아보세요.</p>}
              {performances.length > 0 && <ul className="grid gap-2" aria-label="공연 검색 결과">
                {performances.map((show) => <li key={show.id}><ShowCard show={show} onClick={() => pick(show)} /></li>)}
              </ul>}
              {cursor && <Button variant="secondary" type="button" busy={searching} onClick={() => void search(true)}>공연 더 보기</Button>}
            </>}
      </fieldset>
      <div className="grid min-w-0 grid-cols-2 gap-3"><label className="grid min-w-0 gap-1.5 text-sm font-semibold">장당 최대가격<input required min={1000} step={1000} type="number" className={inputClass} value={maxUnitPrice} onChange={(event) => setMaxUnitPrice(event.target.value)} aria-describedby={usingSource ? 'max-price-hint' : undefined} /></label><label className="grid min-w-0 gap-1.5 text-sm font-semibold">매수<input required min={1} type="number" className={inputClass} value={quantity} onChange={(event) => setQuantity(event.target.value)} /></label></div>
      {usingSource && <p id="max-price-hint" className={`-mt-2 text-xs ${buysNow ? 'font-bold text-ink' : 'text-ink-secondary'}`}>{buysNow ? `지금 가격(${won(source.currentUnitPrice)}) 이상이라 등록하자마자 구매될 수 있어요.` : `지금 가격 ${won(source.currentUnitPrice)}`}</p>}
      <OptionPicker
        label="자동결제 카드" placeholder="카드를 선택하세요" sheetTitle="자동결제 카드 선택"
        value={paymentMethodId} onPick={setPaymentMethodId}
        options={methods.map((method) => ({ value: String(method.id), label: method.alias, sub: method.maskedNumber }))}
      />
      <fieldset className="grid min-w-0 gap-2">
        <legend className="mb-1.5 text-sm font-semibold">좌석 형태</legend>
        <ChoiceChips
          options={seatTypeOptions} value={seatType}
          onToggle={(next) => { setSeatType(next); if (next !== 'RESERVED') setAdjacentOnly(false) }}
        />
      </fieldset>
      {seatType === 'RESERVED' && Number(quantity) >= 2 && <label className="flex min-h-[44px] items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={adjacentOnly} onChange={(event) => setAdjacentOnly(event.target.checked)} /> 연석만 매칭</label>}
      <fieldset>
        <legend className="mb-2 text-sm font-semibold">만료 시각</legend>
        <ChoiceChips options={waitOptions} value={waitMinutes} onToggle={setWaitMinutes} />
        <p className="mt-2 text-sm text-ink-secondary">{recordAt(expiryDate(Number(waitMinutes)))}에 만료</p>
      </fieldset>
      <Button type="submit" disabled={saving} className="w-full">{saving ? '등록 중…' : '자동구매 등록하기'}</Button>
    </form>}
  </div>
}
