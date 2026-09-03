import { Link, Navigate, useParams } from 'react-router'
import { useListingDetail } from '../api/useListingDetail'
import { won } from '../data/mockData'
import { ErrorState, LoadingState } from '../features/common/AsyncState'

const deliveryLabel: Record<string, string> = { PIN: '모바일 PIN', ONSITE: '현장 전달', SHIPPING: '실물 배송', OTHER: '기타' }

export default function ApiTicketDetailPage() {
  const { ticketId } = useParams()
  const listingId = ticketId && /^\d+$/.test(ticketId) ? Number(ticketId) : null
  const { data, loading, error, notFound } = useListingDetail(listingId)

  if (listingId === null || notFound) return <Navigate to="/" replace />
  if (loading) return <LoadingState message="매물 상세를 불러오는 중이에요." />
  if (error || !data) return <ErrorState error={error} title="매물을 불러오지 못했어요." action={<Link className="inline-flex min-h-11 items-center font-bold text-green-deep" to="/">마켓으로 돌아가기</Link>} />

  const { listing, performance } = data
  const seat = listing.seatType === 'STANDING'
    ? `${listing.seatGrade} · 입장번호 ${listing.entryNo?.join(', ') ?? '-'}`
    : [listing.seatGrade, listing.floor ? `${listing.floor}층` : '', listing.zone, listing.rowNo ? `${listing.rowNo}열` : '', listing.seatNumbers?.length ? `${listing.seatNumbers.join(', ')}번` : ''].filter(Boolean).join(' ')
  const startsAt = new Intl.DateTimeFormat('ko-KR', { dateStyle: 'long', timeStyle: 'short' }).format(new Date(listing.sessionStartsAt))

  return <div className="flex flex-col gap-5">
    <h1 className="sr-only text-2xl font-bold md:not-sr-only">티켓 상세</h1>
    <div className="grid gap-6 md:grid-cols-[320px_1fr]">
      {performance.posterUrl ? <img src={performance.posterUrl} alt={`${performance.title} 포스터`} width={320} height={440} className="aspect-[2/3] w-full rounded-md object-cover" /> : <div className="aspect-[2/3] rounded-md bg-soft" />}
      <div className="flex flex-col gap-5">
        <div><p className="text-sm font-bold text-green-deep">{performance.genre}</p><h2 className="text-2xl font-bold text-ink">{performance.title}</h2><p className="mt-1 text-sm text-ink-secondary">{startsAt} · {performance.venueName}</p></div>
        <div><p className="text-sm text-ink-secondary line-through">정가 {won(listing.faceValue)}</p><p className="text-2xl font-bold">{won(listing.currentUnitPrice)}</p>{listing.type === 'DUTCH' && <p className="text-xs font-bold text-orange-strong">실시간 인하 매물 · 결제 직전 가격을 다시 확인합니다.</p>}</div>
        <dl className="grid grid-cols-3 gap-2 rounded-md bg-surface p-4"><div><dt className="text-xs text-ink-secondary">좌석</dt><dd className="text-sm font-semibold">{seat}</dd></div><div><dt className="text-xs text-ink-secondary">매수</dt><dd className="text-sm font-semibold">{listing.quantity}매</dd></div><div><dt className="text-xs text-ink-secondary">가격제안</dt><dd className="text-sm font-semibold">{listing.negotiable ? '가능' : '불가'}</dd></div></dl>
        <section><h3 className="text-base font-bold">가능한 양도 방식</h3><div className="mt-2 flex flex-wrap gap-2">{listing.delivery.map((method) => <span key={method} className="rounded-pill border border-line bg-surface px-3 py-2 text-sm font-semibold">{deliveryLabel[method] ?? method}</span>)}</div></section>
        {listing.description && <section className="rounded-md bg-soft p-4"><h3 className="text-sm font-bold">판매자 설명</h3><p className="mt-1 whitespace-pre-wrap text-sm text-ink-secondary">{listing.description}</p></section>}
        <div className="rounded-md bg-green-soft p-4 text-sm"><b className="text-green-deep">KETIT 에스크로 안전결제</b><p className="mt-1">구매확정 전까지 결제 대금을 안전하게 보관합니다.</p></div>
        <Link to={`/tickets/${listing.listingId}/offers`} className="flex min-h-12 items-center justify-center rounded-md border border-line font-bold">가격제안 확인하기</Link>
        <Link to={`/checkout/${listing.listingId}`} className="flex min-h-[52px] items-center justify-center rounded-md bg-ink text-base font-bold text-surface">안전결제로 구매하기</Link>
      </div>
    </div>
  </div>
}
