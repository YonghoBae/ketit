import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { ApiError, catalogApi, listingApi, type ListingCreateRequest, type PerformanceSummary } from '../api'
import { useAuth } from '../auth/AuthProvider'
import { won } from '../data/mockData'
import { ErrorState, FieldErrors } from '../features/common/AsyncState'

const field = 'min-h-[44px] w-full rounded-md border border-line bg-surface px-3 text-base text-ink focus:border-green'
const deliveries = [
  ['PIN', '모바일 PIN'], ['ONSITE', '현장 전달'], ['SHIPPING', '실물 배송'], ['OTHER', '기타'],
] as const

const parseNumbers = (value: string) => value.split(',').map((item) => Number(item.trim().replace(/\D/g, ''))).filter(Number.isInteger)
const isPriceUnit = (value: number) => value >= 1000 && value % 1000 === 0
const toSeoulOffset = (value: string) => value ? `${value}:00+09:00` : ''
const toLocalInput = (value: string) => value ? value.slice(0, 16) : ''

function nowInSeoul(): string {
  const date = new Date(Date.now() + 9 * 60 * 60 * 1000)
  return `${date.toISOString().slice(0, -1)}+09:00`
}

export default function ApiSellCreatePage() {
  const { token } = useAuth()
  const [performances, setPerformances] = useState<PerformanceSummary[]>([])
  const [performanceId, setPerformanceId] = useState(0)
  const [sessions, setSessions] = useState<{ id: number; startsAt: string }[]>([])
  const [sessionStartsAt, setSessionStartsAt] = useState('')
  const [grades, setGrades] = useState<{ name: string; faceValue: number }[]>([])
  const [faceValueRequired, setFaceValueRequired] = useState(false)
  const [seatGrade, setSeatGrade] = useState('')
  const [faceValue, setFaceValue] = useState(0)
  const [quantity, setQuantity] = useState(1)
  const [seatType, setSeatType] = useState<'RESERVED' | 'STANDING'>('RESERVED')
  const [floor, setFloor] = useState(1)
  const [zone, setZone] = useState('')
  const [rowNo, setRowNo] = useState('')
  const [numbers, setNumbers] = useState('')
  const [adjacent, setAdjacent] = useState(false)
  const [delivery, setDelivery] = useState<ListingCreateRequest['delivery']>(['PIN'])
  const [type, setType] = useState<'NORMAL' | 'DUTCH'>('NORMAL')
  const [price, setPrice] = useState(0)
  const [negotiable, setNegotiable] = useState(false)
  const [startPrice, setStartPrice] = useState(0)
  const [floorPrice, setFloorPrice] = useState(0)
  const [stepAmount, setStepAmount] = useState(1000)
  const [stepIntervalMin, setStepIntervalMin] = useState(10)
  const [description, setDescription] = useState('')
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | ApiError | null>(null)
  const [createdId, setCreatedId] = useState<number | null>(null)

  useEffect(() => {
    let active = true
    catalogApi.performances({ limit: 100 }).then((page) => {
      if (!active) return
      setPerformances(page.items)
      setPerformanceId(page.items[0]?.id ?? 0)
    }).catch((cause) => setError(cause instanceof ApiError ? cause : '공연을 불러오지 못했습니다.')).finally(() => setLoading(false))
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!performanceId) return
    let active = true
    Promise.all([catalogApi.sessions(performanceId), catalogApi.seatGrades(performanceId)])
      .then(([sessionPage, gradeResult]) => {
        if (!active) return
        setSessions(sessionPage.items)
        setSessionStartsAt(sessionPage.items[0]?.startsAt ?? '')
        setGrades(gradeResult.grades)
        setFaceValueRequired(gradeResult.faceValueInputRequired)
        setSeatGrade(gradeResult.grades[0]?.name ?? '')
        setFaceValue(gradeResult.grades[0]?.faceValue ?? 0)
      })
      .catch((cause) => { if (active) setError(cause instanceof ApiError ? cause : '회차 정보를 불러오지 못했습니다.') })
    return () => { active = false }
  }, [performanceId])

  const effectiveFaceValue = useMemo(() => grades.find((grade) => grade.name === seatGrade)?.faceValue ?? faceValue, [faceValue, grades, seatGrade])

  const toggleDelivery = (method: ListingCreateRequest['delivery'][number]) => {
    setDelivery((current) => current.includes(method) ? current.filter((value) => value !== method) : [...current, method])
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); setError(null)
    const seatValues = parseNumbers(numbers)
    if (!performanceId || !sessionStartsAt) return setError('공연과 회차를 선택해주세요.')
    if (!seatGrade.trim()) return setError('좌석 등급을 입력해주세요.')
    if (delivery.length === 0) return setError('양도 방식을 1개 이상 선택해주세요.')
    if (seatValues.length !== quantity || new Set(seatValues).size !== quantity || seatValues.some((value) => value < 1)) return setError(`좌석/입장 번호를 ${quantity}개 중복 없이 입력해주세요.`)
    if (seatType === 'RESERVED' && (!Number.isInteger(floor) || floor < 1 || !rowNo.trim())) return setError('지정석은 층과 열이 필수입니다.')
    if (faceValueRequired && (!Number.isInteger(faceValue) || faceValue < 1)) return setError('정가를 1원 이상의 정수로 입력해주세요.')
    if (type === 'NORMAL' && (!isPriceUnit(price) || price > effectiveFaceValue)) return setError(`판매가는 1,000원 단위이며 정가 ${won(effectiveFaceValue)} 이하여야 합니다.`)
    if (type === 'DUTCH' && (!isPriceUnit(startPrice) || !isPriceUnit(floorPrice) || startPrice > effectiveFaceValue || floorPrice > startPrice || stepAmount < 1 || stepIntervalMin < 1)) return setError('더치 가격은 1,000원 단위·정가 이하이고, 최저가는 시작가 이하여야 합니다.')
    if (!token) return setError('로그인이 필요합니다.')

    const base = {
      performanceId, sessionStartsAt, quantity, seatGrade: seatGrade.trim(), delivery,
      ...(faceValueRequired ? { faceValue } : {}),
      ...(zone.trim() ? { zone: zone.trim() } : {}),
      ...(description.trim() ? { description: description.trim() } : {}),
    }
    const seat = seatType === 'RESERVED'
      ? { seatType, floor, rowNo: rowNo.trim(), seatNumbers: seatValues, sellerAttestedAdjacent: quantity >= 2 && adjacent }
      : { seatType, entryNo: seatValues, sellerAttestedAdjacent: false as const }
    const pricing = type === 'NORMAL'
      ? { type, price, negotiable }
      : { type, dutch: { startPrice, floorPrice, stepAmount, stepIntervalMin, startedAt: nowInSeoul() } }
    const request = { ...base, ...seat, ...pricing } as ListingCreateRequest

    setSubmitting(true)
    try { setCreatedId((await listingApi.create(token, request)).listingId) }
    catch (cause) { setError(cause instanceof ApiError ? cause : '매물 등록에 실패했습니다.') }
    finally { setSubmitting(false) }
  }

  if (createdId) return <div className="rounded-md bg-surface p-8 text-center"><h1 className="text-xl font-bold">매물이 등록됐어요.</h1><Link to={`/tickets/${createdId}`} className="mt-5 inline-flex min-h-12 items-center rounded-md bg-ink px-6 font-bold text-surface">등록한 매물 보기</Link></div>

  return <form onSubmit={submit} noValidate className="flex flex-col gap-5"><h1 className="text-2xl font-bold">티켓 판매 등록</h1>
    {loading ? <p role="status">공연을 불러오는 중이에요.</p> : <section className="grid gap-3 rounded-md bg-surface p-4"><label className="text-sm font-semibold">공연<select className={field} value={performanceId} onChange={(e) => setPerformanceId(Number(e.target.value))}>{performances.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label><label className="text-sm font-semibold">공연 회차 일시<input className={field} type="datetime-local" list="known-sessions" value={toLocalInput(sessionStartsAt)} onChange={(e) => setSessionStartsAt(toSeoulOffset(e.target.value))} /><datalist id="known-sessions">{sessions.map((item) => <option key={item.id} value={toLocalInput(item.startsAt)} />)}</datalist><span className="mt-1 block text-xs font-normal text-ink-secondary">기존 회차를 선택하거나 새 회차 일시를 직접 입력할 수 있어요.</span></label></section>}
    <section className="grid gap-3 rounded-md bg-surface p-4"><div className="grid grid-cols-2 gap-2"><label className="text-sm font-semibold">수량<input className={field} type="number" min={1} value={quantity} onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))} /></label><label className="text-sm font-semibold">좌석 형태<select className={field} value={seatType} onChange={(e) => { setSeatType(e.target.value as 'RESERVED' | 'STANDING'); setAdjacent(false) }}><option value="RESERVED">지정석</option><option value="STANDING">스탠딩</option></select></label></div>
      {grades.length ? <label className="text-sm font-semibold">좌석 등급<select className={field} value={seatGrade} onChange={(e) => setSeatGrade(e.target.value)}>{grades.map((grade) => <option key={grade.name} value={grade.name}>{grade.name} · {won(grade.faceValue)}</option>)}</select></label> : <label className="text-sm font-semibold">좌석 등급<input className={field} value={seatGrade} onChange={(e) => setSeatGrade(e.target.value)} /></label>}
      {faceValueRequired && <label className="text-sm font-semibold">티켓 정가<input className={field} type="number" min={1} step={1} value={faceValue || ''} onChange={(e) => setFaceValue(Number(e.target.value))} /></label>}
      {seatType === 'RESERVED' ? <div className="grid grid-cols-3 gap-2"><label className="text-sm font-semibold">층<input className={field} type="number" min={1} value={floor} onChange={(e) => setFloor(Number(e.target.value))} /></label><label className="text-sm font-semibold">구역<input className={field} value={zone} onChange={(e) => setZone(e.target.value)} /></label><label className="text-sm font-semibold">열<input className={field} value={rowNo} onChange={(e) => setRowNo(e.target.value)} /></label></div> : <label className="text-sm font-semibold">구역 (선택)<input className={field} value={zone} onChange={(e) => setZone(e.target.value)} /></label>}
      <label className="text-sm font-semibold">{seatType === 'RESERVED' ? '좌석 번호' : '입장 번호'}<input className={field} value={numbers} onChange={(e) => setNumbers(e.target.value)} placeholder={`쉼표로 ${quantity}개 입력`} /></label>
      {seatType === 'RESERVED' && quantity >= 2 && <label className="flex min-h-11 items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={adjacent} onChange={(e) => setAdjacent(e.target.checked)} /> 판매자 연석 보증</label>}
    </section>
    <fieldset className="rounded-md bg-surface p-4"><legend className="font-bold">양도 방식</legend><div className="grid grid-cols-2 gap-2">{deliveries.map(([id, label]) => <label key={id} className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={delivery.includes(id)} onChange={() => toggleDelivery(id)} />{label}</label>)}</div></fieldset>
    <section className="grid gap-3 rounded-md bg-surface p-4"><label className="text-sm font-semibold">판매 방식<select className={field} value={type} onChange={(e) => setType(e.target.value as 'NORMAL' | 'DUTCH')}><option value="NORMAL">일반 판매</option><option value="DUTCH">더치옥션</option></select></label>{type === 'NORMAL' ? <><label className="text-sm font-semibold">1매당 판매가<input className={field} type="number" min={1000} step={1000} value={price || ''} onChange={(e) => setPrice(Number(e.target.value))} /></label><label className="flex min-h-11 items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={negotiable} onChange={(e) => setNegotiable(e.target.checked)} /> 가격제안 허용</label></> : <div className="grid gap-2 sm:grid-cols-2"><label className="text-sm font-semibold">시작가<input className={field} type="number" min={1000} step={1000} value={startPrice || ''} onChange={(e) => setStartPrice(Number(e.target.value))} /></label><label className="text-sm font-semibold">최저가<input className={field} type="number" min={1000} step={1000} value={floorPrice || ''} onChange={(e) => setFloorPrice(Number(e.target.value))} /></label><label className="text-sm font-semibold">인하 금액<input className={field} type="number" min={1} value={stepAmount} onChange={(e) => setStepAmount(Number(e.target.value))} /></label><label className="text-sm font-semibold">인하 주기(분)<input className={field} type="number" min={1} value={stepIntervalMin} onChange={(e) => setStepIntervalMin(Number(e.target.value))} /></label></div>}</section>
    <label className="text-sm font-semibold">판매자 설명<textarea className={`${field} min-h-28 py-3`} maxLength={1000} value={description} onChange={(e) => setDescription(e.target.value)} /></label>
    {typeof error === 'string' && <p role="alert" className="rounded-md bg-orange-soft p-3 text-sm">{error}</p>}{error instanceof ApiError && <><ErrorState error={error} title="매물을 등록하지 못했어요." /><FieldErrors error={error} /></>}<button disabled={submitting || loading} className="min-h-[52px] rounded-md bg-ink font-bold text-surface disabled:opacity-45">{submitting ? '등록 중...' : '매물 등록하기'}</button>
  </form>
}
