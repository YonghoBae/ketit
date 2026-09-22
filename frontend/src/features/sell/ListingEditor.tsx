import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { ApiError, type Listing, type PerformanceSummary } from '../../api'
import { CameraIcon } from '../../AppShell/icons'
import Button from '../common/Button'
import { buttonClass } from '../common/buttonStyles'
import TextField from '../common/TextField'
import Modal from '../common/Modal'
import UnsavedChangesGuard from '../common/UnsavedChangesGuard'
import { ErrorState, FieldErrors, LoadingState } from '../common/AsyncState'
import SearchField from '../market/SearchField'
import { won } from '../../data/mockData'
import { draftFromListing, listingPayload, newListingDraft, payoutPreview, seoulInput, validateListing, type GradeResult, type ListingDraft } from './listingForm'
import type { ListingWorkspace, SellerEligibility } from './listingWorkspace'
import TicketOcr from './TicketOcr'
import { applyOcrSuggestion } from './ocrSuggestions'
import SellPrerequisites from './SellPrerequisites'
import { ChoiceChips, DutchPreview, GradeTiles, Label, NumberCells, Question, SaleTypeTiles, ShowCard, StepBar, Stepper, chipClass, fieldClass, sessionLabel } from './sellControls'

/** 배송은 제공하지 않는다(2026-09-18 결정). 전달은 당사자가 PIN·현장·직접 협의로 알아서 한다. 옛 매물이 SHIPPING을 갖고 있으면 그 칩만 읽기용으로 보인다. */
const deliveryOptions = [['PIN', '모바일 PIN'], ['ONSITE', '현장 전달'], ['OTHER', '직접 협의']] as const
const seatTypeOptions = [['RESERVED', '지정석'], ['STANDING', '스탠딩']] as const
const stepAmountOptions = ['1000', '2000', '5000', '10000']
/** 한 매물의 매수 상한. 서버 계약은 1 이상만 정하지만, 좌석 번호 칸이 매수만큼 생기는 화면에서 무제한은 화면을 깨뜨린다. */
const MAX_QUANTITY = 20
const stepIntervalOptions = [['10', '10분'], ['30', '30분'], ['60', '1시간'], ['180', '3시간'], ['1440', '하루']] as const

function SessionDateTimeField({ value, error, onConfirm, onCancel }: {
  value: string
  error?: string
  onConfirm: (value: string) => void
  onCancel: () => void
}) {
  const [date, setDate] = useState(value.slice(0, 10))
  const [time, setTime] = useState(value.slice(11, 16))

  const complete = /^\d{4}-\d{2}-\d{2}$/.test(date) && /^\d{2}:\d{2}$/.test(time)
  return <fieldset className="grid gap-3 rounded-md border border-line bg-surface p-4" aria-describedby={error ? 'session-datetime-error' : undefined}>
    <legend className="px-1 text-sm font-bold text-ink">공연 회차 일시</legend>
    <p className="text-xs text-ink-secondary">티켓에 적힌 날짜와 시간을 선택한 뒤 확인을 눌러주세요.</p>
    <div className="grid grid-cols-2 gap-3">
      <label className="grid gap-2 text-sm font-bold text-ink">날짜<input type="date" className={fieldClass} value={date} onChange={(event) => setDate(event.target.value)} /></label>
      <label className="grid gap-2 text-sm font-bold text-ink">시간<input type="time" className={fieldClass} value={time} onChange={(event) => setTime(event.target.value)} /></label>
    </div>
    {error && <p id="session-datetime-error" role="alert" className="text-sm text-red-800">{error}</p>}
    <div className="grid grid-cols-2 gap-3">
      <button type="button" className={buttonClass('secondary')} onClick={onCancel}>취소</button>
      <button type="button" className={buttonClass('accent')} disabled={!complete} onClick={() => onConfirm(`${date}T${time}`)}>확인</button>
    </div>
  </fieldset>
}
/** 서버 필드 오류를 화면 라벨로 옮긴다. 없으면 API 필드명이 그대로 사용자에게 보인다. */
const fieldLabels: Record<string, string> = {
  performanceId: '공연', sessionStartsAt: '공연 회차 일시', quantity: '매수', seatType: '좌석 형태',
  seatGrade: '좌석 등급', floor: '층', zone: '구역', rowNo: '열', seatNumbers: '좌석 번호',
  entryNo: '입장 번호', sellerAttestedAdjacent: '연석 보증', delivery: '전달 방법', type: '판매 방식',
  price: '판매가', faceValue: '정가', negotiable: '가격제안 허용', description: '설명',
  'dutch.startPrice': '시작가', 'dutch.floorPrice': '최저가',
  'dutch.stepAmount': '하락폭', 'dutch.stepIntervalMin': '하락 간격',
}

/**
 * 단계형 위저드. 한 화면에 질문 하나 — 공연·회차 → 좌석 → 가격·전달 → 확인.
 * 예전 여섯 섹션 한 페이지는 비활성 폼 다섯 개를 미리 펼쳐 놓아 글이 본문을 덮었다
 * (2026-09-17 감사·사용자 결정: 후보 A). 검증·페이로드·OCR 적용 규칙은 `listingForm.ts`·
 * `ocrSuggestions.ts` 그대로고, 이 파일은 순서와 컨트롤만 바꿨다.
 */
const STEPS = ['공연·회차', '좌석', '가격·전달', '확인'] as const
/** 단계별로 보여줄 검증 키. `다음`은 자기 단계의 오류만 막는다. */
const stepFields: Record<number, string[]> = {
  0: ['performance', 'session'],
  1: ['quantity', 'numbers', 'floor', 'rowNo', 'seatGrade', 'faceValue'],
  2: ['delivery', 'price', 'startPrice', 'floorPrice', 'stepAmount', 'stepIntervalMin'],
  3: ['description', 'form'],
}

export default function ListingEditor({ api, token, eligibility, original, onSaved, onReload }: {
  api: ListingWorkspace; token: string; eligibility: SellerEligibility; original?: Listing; onSaved: (id: number) => void; onReload: () => void
}) {
  const onlyDescription = !!original && original.status !== 'AVAILABLE'
  const [step, setStep] = useState(onlyDescription ? 3 : original ? 1 : 0)
  const [draft, setDraft] = useState<ListingDraft>(() => original ? draftFromListing(original) : { ...newListingDraft, delivery: ['PIN'] })
  const initialDraft = useRef(JSON.stringify(draft))
  const saved = useRef(false)
  const [negotiable, setNegotiable] = useState(original?.negotiable ?? false)
  const [performance, setPerformance] = useState<PerformanceSummary | null>(null)
  const [performanceId, setPerformanceId] = useState(original?.performanceId ?? 0)
  const [performances, setPerformances] = useState<PerformanceSummary[]>([])
  const [query, setQuery] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [searchedQuery, setSearchedQuery] = useState('')
  const [cursor, setCursor] = useState<string | null>(null)
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState<unknown>(null)
  const [sessions, setSessions] = useState<{ id: number; startsAt: string }[]>([])
  const [sessionCursor, setSessionCursor] = useState<string | null>(null)
  const [sessionLoading, setSessionLoading] = useState(false)
  const [freeSession, setFreeSession] = useState(false)
  const [grades, setGrades] = useState<GradeResult | null>(null)
  const [metadataError, setMetadataError] = useState<unknown>(null)
  const [metadataLoading, setMetadataLoading] = useState(false)
  const [metadataRetry, setMetadataRetry] = useState(0)
  const [ocrOpen, setOcrOpen] = useState(false)
  const [ocrApplied, setOcrApplied] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [submitError, setSubmitError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const submitting = useRef(false)
  const searchRequest = useRef(0)
  const selectedPerformance = useRef(performanceId)
  const formRef = useRef<HTMLFormElement>(null)
  const sellerBlocked = !original && (!eligibility.verifiedAccount || !eligibility.activeCard || eligibility.sellerStatus !== 'ACTIVE')
  const change = <K extends keyof ListingDraft>(key: K, value: ListingDraft[K]) => setDraft((current) => ({ ...current, [key]: value }))

  /** 첫 오류로 화면을 옮긴다. 오류 표시 자체는 TextField가 role="alert"·aria-invalid로 그린다. */
  const focusFirstError = () => {
    requestAnimationFrame(() => {
      const form = formRef.current
      if (!form) return
      const target = form.querySelector<HTMLElement>('[aria-invalid="true"]') ?? form.querySelector<HTMLElement>('[role="alert"]')
      target?.scrollIntoView({ block: 'center', behavior: 'smooth' })
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) target.focus({ preventScroll: true })
    })
  }

  useEffect(() => {
    selectedPerformance.current = performanceId
    if (!performanceId) return
    let active = true
    // Clear stale metadata while synchronizing a different catalog resource.
    // eslint-disable-next-line react/set-state-in-effect
    setMetadataLoading(true); setMetadataError(null); setGrades(null); setSessions([]); setSessionCursor(null)
    Promise.all([api.performance(performanceId), api.sessions(performanceId), api.seatGrades(performanceId)])
      .then(([show, sessionPage, gradePage]) => {
        if (!active) return
        setPerformance(show); setSessions(sessionPage.items); setSessionCursor(sessionPage.nextCursor); setGrades(gradePage)
        if (!original) setDraft((current) => ({ ...current, seatGrade: current.seatGrade || (gradePage.grades[0]?.name ?? '') }))
      }).catch((error) => { if (active) setMetadataError(error) }).finally(() => { if (active) setMetadataLoading(false) })
    return () => { active = false; selectedPerformance.current = 0 }
  }, [api, performanceId, metadataRetry, original])

  // 입력하면 바로 찾는다. 검색 버튼·결과 드롭다운·더 보기 버튼 세 개를 누르던 흐름을 없앤다.
  useEffect(() => {
    const term = query.trim()
    if (!term || performanceId) return
    const timer = setTimeout(() => void search(false, term), 300)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, performanceId])
  useEffect(() => () => { searchRequest.current++ }, [])
  const search = async (more: boolean, term = searchedQuery) => {
    const request = ++searchRequest.current
    setSearching(true); setSearchError(null)
    try {
      const page = await api.performances({ q: term, limit: 20, ...(more && cursor ? { cursor } : {}) })
      if (request !== searchRequest.current) return
      setPerformances((current) => more ? [...current, ...page.items.filter((item) => !current.some((old) => old.id === item.id))] : page.items)
      setCursor(page.nextCursor); setSearchedQuery(term)
    } catch (error) { if (request === searchRequest.current) setSearchError(error) }
    finally { if (request === searchRequest.current) setSearching(false) }
  }
  const pickPerformance = (id: number) => {
    setPerformance(null); setPerformanceId(id); setGrades(null); setMetadataError(null); setMetadataLoading(false); setSessions([]); setSessionCursor(null)
    setFreeSession(false)
    if (!id) { setPerformances([]); setSearchedQuery(''); setCursor(null); change('session', '') }
  }
  const moreSessions = async () => {
    if (!sessionCursor || sessionLoading) return
    const id = performanceId
    setSessionLoading(true)
    try {
      const page = await api.sessions(id, sessionCursor)
      if (selectedPerformance.current !== id) return
      setSessions((current) => [...current, ...page.items.filter((item) => !current.some((old) => old.id === item.id))]); setSessionCursor(page.nextCursor)
    } catch (error) { if (selectedPerformance.current === id) setMetadataError(error) }
    finally { setSessionLoading(false) }
  }

  const validate = () => {
    if (!performance || !grades) return { performance: '공연을 먼저 선택해주세요.' }
    return validateListing(draft, performance, grades, original)
  }
  const next = () => {
    const all = validate()
    const mine = Object.fromEntries(Object.entries(all).filter(([key]) => stepFields[step].includes(key)))
    setErrors(mine); setSubmitError(null)
    if (Object.keys(mine).length) { focusFirstError(); return }
    setStep((current) => Math.min(current + 1, STEPS.length - 1))
  }
  const back = () => { setErrors({}); setStep((current) => Math.max(current - 1, original ? (onlyDescription ? 3 : 1) : 0)) }
  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (step < STEPS.length - 1) { next(); return }
    if (submitting.current || metadataLoading) return
    const validation = validate()
    setErrors(validation); setSubmitError(null)
    if (Object.keys(validation).length) {
      // 앞 단계 오류면 그 단계로 데려간다. 확인 화면에서 "안 된다"만 보이면 고칠 곳이 없다.
      const firstStep = Number(Object.keys(stepFields).find((s) => stepFields[Number(s)].some((key) => key in validation)) ?? 3)
      setStep(firstStep); focusFirstError(); return
    }
    if (!grades) return
    const payload = listingPayload(draft, performanceId, grades.faceValueInputRequired, negotiable, original)
    if (original && Object.keys(payload).length === 1) { setErrors({ form: '변경한 내용이 없습니다.' }); return }
    submitting.current = true; setBusy(true)
    try {
      const result = original ? await api.update(token, original.listingId, payload) : await api.create(token, payload)
      saved.current = true
      onSaved(result.listingId)
    } catch (error) { setSubmitError(error) }
    finally { submitting.current = false; setBusy(false) }
  }

  const text = (key: keyof ListingDraft, label: string, props: { type?: string; hint?: string; step?: number; min?: number; max?: number; maxLength?: number; inputMode?: 'numeric'; disabled?: boolean } = {}) =>
    <TextField label={label} value={String(draft[key])} error={errors[key]} {...props} onChange={(event) => change(key, event.target.value as never)} />
  const faceValue = grades?.faceValueInputRequired ? Number(draft.faceValue) : grades?.grades.find((grade) => grade.name === draft.seatGrade)?.faceValue
  const sessionText = draft.session ? sessionLabel(draft.session) : ''
  const errorCount = Object.keys(errors).filter((key) => key !== 'form').length
  const lockedDutch = original?.type === 'DUTCH'
  const preview = payoutPreview(draft)
  const row = (label: string, value: string, strong = false) =>
    <div className={`flex items-center justify-between gap-3 ${strong ? 'text-base font-bold' : 'text-sm'}`}><span>{label}</span><b className="tabular-nums">{value}</b></div>

  // 조건을 갖추지 못했으면 폼을 아예 그리지 않는다. 쓸 수 없는 단계형 폼을 비활성으로 깔아 두면
  // 같은 말이 배너·비활성 버튼·하단 문구로 세 번 반복된다(SellPrerequisites의 주석 참고).
  if (sellerBlocked) return <SellPrerequisites eligibility={eligibility} onReload={onReload} />

  return <form ref={formRef} onSubmit={submit} noValidate className="grid gap-5">
    {(JSON.stringify(draft) !== initialDraft.current || performanceId !== (original?.performanceId ?? 0) || negotiable !== (original?.negotiable ?? false) || searchInput.trim() !== '') && <UnsavedChangesGuard saved={saved} />}
    {!onlyDescription && <StepBar steps={[...STEPS]} current={step} />}

    <fieldset disabled={busy} className="grid min-w-0 gap-5">
      {step === 0 && <>
        <Question>공연과 회차</Question>
        {ocrApplied && <p role="status" className="rounded-md bg-green-soft p-3 text-sm text-ink">사진에서 읽은 정보를 채웠어요. 공연을 확인하고, 매수와 판매가는 직접 정해주세요.</p>}
        {performanceId ? (
          performance ? <ShowCard show={performance} selected action={<button type="button" className="text-sm font-bold text-brand-green" onClick={() => pickPerformance(0)}>변경</button>} />
            : metadataLoading ? <LoadingState message="공연 정보를 불러오는 중이에요." /> : null
        ) : <>
          <SearchField value={query} onChange={setQuery} onDraftChange={setSearchInput} placeholder="공연명, 아티스트" label="공연 검색" />
          {!query.trim() && !performances.length && <p className="text-sm text-ink-secondary">티켓에 적힌 공연명 그대로 찾아보세요.</p>}
          {!!searchError && <ErrorState error={searchError} action={<Button onClick={() => void search(false, query.trim())}>다시 검색</Button>} />}
          {searching && !performances.length && <LoadingState message="공연을 찾고 있어요." />}
          {!searching && searchedQuery && !performances.length && <p role="status" className="text-sm text-ink-secondary">'{searchedQuery}' 검색 결과가 없어요. 공연명이나 아티스트로 다시 찾아보세요.</p>}
          {performances.length > 0 && <ul className="grid gap-2" aria-label="공연 검색 결과">{performances.map((show) => <li key={show.id}><ShowCard show={show} onClick={() => pickPerformance(show.id)} /></li>)}</ul>}
          {cursor && <Button variant="secondary" busy={searching} onClick={() => void search(true)}>공연 더 보기</Button>}
        </>}
        {/* 사진은 모드가 아니라 보조 행동이다 — 검색 아래 보조 버튼 하나, 누르면 바텀시트(후보 A, 2026-09-18 결정).
            예전 검정 타일 두 개는 모드 선택처럼 보였고 누르면 사라져 무슨 일이 난 건지 알 수 없었다. */}
        {!performanceId && !original && <button type="button" className={`${buttonClass('secondary')} w-full gap-2`} onClick={() => setOcrOpen(true)}><CameraIcon className="size-5" />티켓 사진으로 채우기</button>}
        {!original && <Modal open={ocrOpen} onClose={() => setOcrOpen(false)} title="티켓 사진으로 채우기" placement="bottom">
          <TicketOcr variant="sheet" api={api} token={token} disabled={busy || metadataLoading} onApply={(result) => {
            setDraft((current) => applyOcrSuggestion(current, result)); setErrors({}); setSubmitError(null); setOcrOpen(false); setOcrApplied(true)
            if (result.performanceId !== null) { if (result.performanceId !== performanceId) setPerformance(null); setPerformanceId(result.performanceId) }
          }} />
        </Modal>}
        {errors.performance && <p role="alert" className="text-sm text-red-800">{errors.performance}</p>}
        {!!metadataError && <ErrorState error={metadataError} action={<Button onClick={() => setMetadataRetry((value) => value + 1)}>공연 정보 다시 불러오기</Button>} />}
        {performance && <div className="grid gap-2">
          <Label>회차</Label>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="회차">
            {sessions.map((item) => { const value = seoulInput(item.startsAt); return <button key={item.id} type="button" role="radio" aria-checked={draft.session === value} className={chipClass(draft.session === value)} onClick={() => { change('session', value); setFreeSession(false) }}>{sessionLabel(value)}</button> })}
            {sessionCursor && <button type="button" className={chipClass(false)} disabled={sessionLoading} onClick={() => void moreSessions()}>{sessionLoading ? '불러오는 중…' : '회차 더 보기'}</button>}
            {!freeSession && <button type="button" className="inline-flex min-h-11 items-center px-2 text-sm font-bold text-brand-green" onClick={() => setFreeSession(true)}>{sessions.length ? '목록에 없어요' : '회차 직접 입력'}</button>}
          </div>
          {/* 자유 입력은 세 경우만: 사용자가 '목록에 없어요'를 눌렀거나, 회차 목록이 비었거나, 사진에서 읽은 회차가 목록에 없을 때.
              사진 회차가 칩과 같으면 칩만 켜져 있어야 한다 — 둘 다 보이면 어느 쪽이 진짜인지 헷갈린다. */}
          {(freeSession || (!sessions.length && !sessionLoading) || (draft.session && !sessionLoading && !sessions.some((item) => seoulInput(item.startsAt) === draft.session))) && <SessionDateTimeField key={draft.session} value={draft.session} error={errors.session} onCancel={() => setFreeSession(false)} onConfirm={(value) => { change('session', value); setErrors((current) => Object.fromEntries(Object.entries(current).filter(([key]) => key !== 'session'))); setFreeSession(false) }} />}
          {!freeSession && errors.session && <p role="alert" className="text-sm text-red-800">{errors.session}</p>}
        </div>}
      </>}

      {step === 1 && <>
        <Question sub={original ? `${performance?.title ?? ''} · ${sessionLabel(seoulInput(original.sessionStartsAt))} · 회차 변경 불가` : undefined}>좌석</Question>
        {metadataLoading && <LoadingState message="좌석 등급을 확인하고 있어요." />}
        {!!metadataError && <ErrorState error={metadataError} action={<Button onClick={() => setMetadataRetry((value) => value + 1)}>공연 정보 다시 불러오기</Button>} />}
        {grades && (grades.faceValueInputRequired
          ? <div className="grid grid-cols-2 gap-3">{text('seatGrade', '좌석 등급', { maxLength: 30 })}{text('faceValue', '정가', { type: 'number', min: 1, step: 1, max: 100000000 })}</div>
          : <div className="grid gap-2"><Label>좌석 등급</Label><GradeTiles grades={grades.grades} value={draft.seatGrade} onPick={(name) => change('seatGrade', name)} />{errors.seatGrade && <p role="alert" className="text-sm text-red-800">{errors.seatGrade}</p>}</div>)}
        <div className="grid gap-2"><Label>좌석 형태</Label><ChoiceChips options={seatTypeOptions} value={draft.seatType} onToggle={(value) => { change('seatType', value); change('adjacent', false); change('numbers', '') }} /></div>
        <div className="flex items-center justify-between gap-3"><Label>매수</Label><Stepper label="매수" value={draft.quantity} max={MAX_QUANTITY} onChange={(value) => change('quantity', value)} /></div>
        {errors.quantity && <p role="alert" className="text-sm text-red-800">{errors.quantity}</p>}
        {Number(draft.quantity) > MAX_QUANTITY && <p role="alert" className="text-sm text-red-800">한 매물에는 {MAX_QUANTITY}매까지 등록할 수 있어요. 더 많으면 나눠서 등록해주세요.</p>}
        {draft.seatType === 'RESERVED' && <div className="grid grid-cols-2 gap-3">{text('floor', '층', { type: 'number', step: 1, min: -10, max: 99 })}{text('rowNo', '열', { maxLength: 20 })}</div>}
        <div className="grid gap-2">
          <Label>{draft.seatType === 'RESERVED' ? '좌석 번호' : '입장 번호'}</Label>
          <NumberCells label={draft.seatType === 'RESERVED' ? '좌석 번호' : '입장 번호'} value={draft.numbers} count={Number(draft.quantity) || 1} onChange={(value) => change('numbers', value)} />
          {errors.numbers && <p role="alert" className="text-sm text-red-800">{errors.numbers}</p>}
        </div>
        {text('zone', '구역', { maxLength: 30, hint: '선택' })}
        {draft.seatType === 'RESERVED' && Number(draft.quantity) >= 2 && <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" className="checkbox checkbox-sm" checked={draft.adjacent} onChange={(event) => change('adjacent', event.target.checked)} />연석 (붙은 자리)</label>}
      </>}

      {step === 2 && <>
        <Question sub={faceValue ? `정가 ${won(faceValue)} · 1매 기준` : undefined}>가격과 전달</Question>
        <SaleTypeTiles value={draft.type} disabled={lockedDutch} onPick={(value) => change('type', value)} />
        {draft.type === 'NORMAL' ? <>
          <div className="grid gap-1">
            {text('price', '판매가', { type: 'number', min: 1000, step: 1000, inputMode: 'numeric' })}
            {faceValue && Number(draft.price) > 0 && <p className="text-xs text-ink-secondary tabular-nums">{Number(draft.price) > faceValue ? <span className="text-red-800">정가를 넘을 수 없어요</span> : <>정가보다 <span className="font-bold text-brand-green">{Math.round((1 - Number(draft.price) / faceValue) * 100)}% 낮음</span></>}</p>}
          </div>
          <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" className="checkbox checkbox-sm" checked={negotiable} onChange={(event) => setNegotiable(event.target.checked)} />가격제안 허용</label>
        </> : <>
          <fieldset disabled={lockedDutch} className="grid gap-3">
            <div className="grid grid-cols-2 gap-3">{text('startPrice', '시작가', { type: 'number', step: 1000, min: 1000, inputMode: 'numeric' })}{text('floorPrice', '최저가', { type: 'number', step: 1000, min: 1000, inputMode: 'numeric' })}</div>
            <div className="grid grid-cols-2 gap-3">
              <label className="grid gap-2 text-sm font-bold text-ink">얼마씩<select className={fieldClass} value={draft.stepAmount} onChange={(event) => change('stepAmount', event.target.value)}>{[...new Set([...stepAmountOptions, draft.stepAmount])].filter(Boolean).map((value) => <option key={value} value={value}>{Number.isFinite(Number(value)) ? won(Number(value)) : value}</option>)}</select></label>
              <label className="grid gap-2 text-sm font-bold text-ink">몇분마다<select className={fieldClass} value={draft.stepIntervalMin} onChange={(event) => change('stepIntervalMin', event.target.value)}>{stepIntervalOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}{!stepIntervalOptions.some(([value]) => value === draft.stepIntervalMin) && <option value={draft.stepIntervalMin}>{draft.stepIntervalMin}분</option>}</select></label>
            </div>
            {(errors.stepAmount || errors.stepIntervalMin) && <p role="alert" className="text-sm text-red-800">{errors.stepAmount ?? errors.stepIntervalMin}</p>}
          </fieldset>
          <DutchPreview startPrice={draft.startPrice} floorPrice={draft.floorPrice} stepAmount={draft.stepAmount} stepIntervalMin={draft.stepIntervalMin} />
          <p className="text-xs text-ink-secondary">{lockedDutch ? '진행 중인 자동인하는 가격 조건을 바꿀 수 없어요.' : '등록 후에는 가격 조건을 바꿀 수 없어요.'}</p>
        </>}
        <div className="grid gap-2">
          <Label>전달 방법</Label>
          <ChoiceChips multiple options={draft.delivery.includes('SHIPPING') ? [...deliveryOptions, ['SHIPPING', '배송'] as const] : deliveryOptions} value={draft.delivery} onToggle={(method) => change('delivery', draft.delivery.includes(method) ? draft.delivery.filter((item) => item !== method) : [...draft.delivery, method])} />
          {errors.delivery && <p role="alert" className="text-sm text-red-800">{errors.delivery}</p>}
        </div>
      </>}

      {step === 3 && <>
        <Question>{onlyDescription ? '설명만 바꿀 수 있어요' : '확인'}</Question>
        {!onlyDescription && <>
          <div className="flex items-center gap-3 rounded-md bg-surface p-3">
            {performance?.posterUrl ? <img src={performance.posterUrl} alt="" className="h-20 w-14 shrink-0 rounded-sm bg-soft object-cover" /> : <span className="h-20 w-14 shrink-0 rounded-sm bg-soft" aria-hidden="true" />}
            <div className="min-w-0 text-sm text-ink-secondary">
              <p className="truncate text-base font-bold text-ink">{performance?.title}</p>
              <p className="tabular-nums">{sessionText}</p>
              <p>{draft.seatGrade}{draft.seatType === 'RESERVED' ? ` ${draft.floor}층 ${draft.rowNo}열 ${draft.numbers}번` : ` 입장 ${draft.numbers}번`} · {draft.quantity}매</p>
              <p className="mt-1 text-xs font-semibold text-brand-green">{draft.type === 'NORMAL' ? '일반 판매' : '자동인하'}</p>
              <p className="text-lg font-bold text-ink tabular-nums">{draft.type === 'NORMAL' ? won(Number(draft.price) || 0) : `${won(Number(draft.startPrice) || 0)} → ${won(Number(draft.floorPrice) || 0)}`}</p>
            </div>
          </div>
          <div className="grid gap-2 rounded-md bg-soft p-3">
            {row(`티켓 금액 (${preview.quantity || 0}매)`, preview.productAmount ? won(preview.productAmount) : '판매가를 입력해주세요')}
            {row('플랫폼 중개 수수료', '0원')}
            <div className="border-t border-line pt-2">{row('판매자 정산 예정액', preview.payout ? won(preview.payout) : '-', true)}</div>
            {draft.type === 'DUTCH' && <p className="text-xs text-ink-secondary">시작가 기준이에요. 내려간 뒤 팔리면 그만큼 줄어요.</p>}
          </div>
        </>}
        <div className="grid gap-1">
          <label className="grid gap-2 text-sm font-bold text-ink">설명 (선택)<textarea className={`${fieldClass} min-h-24 max-h-64 py-3`} maxLength={1000} placeholder="시야, 수령 방법 등 구매자가 알면 좋은 것" value={draft.description} onChange={(event) => change('description', event.target.value)} /></label>
          <p className="text-right text-xs text-ink-secondary tabular-nums" aria-live="polite">{[...draft.description].length} / 1000</p>
        </div>
        {errors.description && <p role="alert" className="text-sm text-red-800">{errors.description}</p>}
      </>}
    </fieldset>

    {errors.form && <p role="alert">{errors.form}</p>}
    {/* 요약은 role="status"다. 필드 오류가 이미 role="alert"이므로 alert을 하나 더 두면 스크린리더가 같은 사건을 두 번 읽는다. */}
    {errorCount > 0 && <p role="status" className="text-sm text-red-800">입력 {errorCount}곳을 확인해주세요.</p>}
    {!!submitError && <><ErrorState error={submitError} action={submitError instanceof ApiError && submitError.status === 409 ? <Button onClick={onReload}>최신 상태 다시 불러오기 (입력 초기화)</Button> : undefined} /><FieldErrors error={submitError} labels={fieldLabels} />
      {submitError instanceof ApiError && submitError.code === 'PAYMENT_METHOD_NOT_REGISTERED' && <Link to="/my/payments" className="underline">결제수단 관리</Link>}
      {submitError instanceof ApiError && submitError.code === 'LINKED_ACCOUNT_NOT_VERIFIED' && <p>정산 계좌 인증을 완료한 후 판매 조건을 다시 확인해주세요. <Link to="/my/accounts" className="underline">정산 계좌 연결</Link></p>}
    </>}

    <div className="sticky bottom-0 -mx-4 grid grid-cols-[auto_1fr] gap-2 border-t border-line bg-surface p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:static md:mx-0 md:border-0 md:bg-transparent md:p-0">
      {step > (original ? (onlyDescription ? 3 : 1) : 0) ? <Button variant="secondary" className="px-5" onClick={back}>이전</Button> : <span />}
      {step < STEPS.length - 1
        ? <Button type="submit" disabled={step === 0 && (!performance || !grades || metadataLoading)}>다음</Button>
        : <Button type="submit" variant="accent" busy={busy} disabled={metadataLoading || !!metadataError || !grades || (submitError instanceof ApiError && submitError.status === 409)}>{busy ? '저장 중…' : original ? '변경 내용 저장' : '판매 등록하기'}</Button>}
    </div>
    {step === 0 && !performance && <p className="text-sm text-ink-secondary">공연을 검색해 선택하면 다음으로 갈 수 있어요.</p>}
  </form>
}
