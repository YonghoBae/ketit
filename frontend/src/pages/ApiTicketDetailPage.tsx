import { performanceTitle } from '../features/market/performanceTitle'
import { useState } from 'react'
import { Link, Navigate, useParams } from 'react-router'
import { useListingDetail } from '../api/useListingDetail'
import { useAuth } from '../auth/AuthProvider'
import { won } from '../data/mockData'
import { ErrorState, LoadingState } from '../features/common/AsyncState'
import PosterImage from '../features/common/PosterImage'
import { genreLabel } from '../api/catalog'
import { atFloor } from '../features/home-dutch/model'
import DutchPriceBlock from '../features/ticket/DutchPriceBlock'

const deliveryInfo = {
  PIN: { label: '모바일 PIN', hint: '예매처 링크 또는 PIN 전달', fee: 0 },
  ONSITE: { label: '현장 전달', hint: '공연장에서 직접 수령', fee: 0 },
  SHIPPING: { label: '실물 배송', hint: '등기 배송', fee: 3000 },
  OTHER: { label: '기타 방식', hint: '판매자와 전달 방법 확인', fee: 0 },
} as const

const statusLabel = {
  AVAILABLE: '구매 가능', RESERVED: '예약 중', PAYMENT_PENDING: '결제 진행 중',
  SUSPENDED_BY_POLICY: '판매 중지', SOLD: '판매 완료',
} as const

const dateTime = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul', dateStyle: 'long', timeStyle: 'short',
})

export default function ApiTicketDetailPage() {
  const { ticketId } = useParams()
  const { token, user } = useAuth()
  const listingId = ticketId && /^\d+$/.test(ticketId) ? Number(ticketId) : null
  const { data, loading, error, notFound, refresh } = useListingDetail(listingId, token)
  const [deliveryIndex, setDeliveryIndex] = useState(0)
  // 자동인하로 가격이 내려간 것을 이 화면에 머무는 동안 본 적이 있는지. 처음 받은 가격에는
  // 움직임도 안내도 붙이지 않는다 — 들어오자마자 "내려갔어요"라고 하면 거짓말이다.
  const [seenPrice, setSeenPrice] = useState<number | null>(null)
  const [dropNotice, setDropNotice] = useState('')
  const price = data?.listing.currentUnitPrice ?? null
  if (price !== null && price !== seenPrice) {
    if (seenPrice !== null && price < seenPrice) setDropNotice(`가격이 ${won(price)}으로 내려갔어요.`)
    setSeenPrice(price)
  }

  if (listingId === null || notFound) return <Navigate to="/" replace />
  if (loading) return <LoadingState message="티켓 정보를 불러오는 중이에요." />
  if (error || !data) return <ErrorState error={error} title="매물을 불러오지 못했어요." action={<Link className="inline-flex min-h-11 items-center font-bold text-brand-green" to="/">마켓으로 돌아가기</Link>} />

  const { listing, performance } = data
  const selectedDelivery = listing.delivery[deliveryIndex] ?? listing.delivery[0]
  const selectedDeliveryInfo = deliveryInfo[selectedDelivery]
  const available = listing.status === 'AVAILABLE'
  // sellerId는 상세 응답에만 있고 비로그인은 user가 null이다 — 둘 다 있을 때만 판정한다.
  const mine = !!user && !!listing.sellerId && user.id === listing.sellerId
  const seat = listing.seatType === 'STANDING'
    ? `${listing.seatGrade} · 입장번호 ${listing.entryNo?.join(', ') ?? '-'}`
    : [listing.seatGrade, listing.floor ? `${listing.floor}층` : '', listing.zone, listing.rowNo ? `${listing.rowNo}열` : '', listing.seatNumbers?.length ? `${listing.seatNumbers.join(', ')}번` : ''].filter(Boolean).join(' ')
  const discountRate = listing.discountRate ?? Math.floor(((listing.faceValue - listing.currentUnitPrice) * 100) / listing.faceValue)
  const total = listing.currentUnitPrice * listing.quantity + (selectedDeliveryInfo?.fee ?? 0)
  const dutch = listing.type === 'DUTCH' ? listing.dutch ?? null : null
  // 더 내려갈 수 있는 자동인하 매물. 구매 버튼이 "지금 사는 것"과 "기다리는 것"의 갈림길이 된다.
  const dropping = !!dutch && !atFloor(dutch)

  return <div className="flex flex-col gap-5">
    <h1 className="sr-only">티켓 상세</h1>
    <div className="grid gap-6 md:grid-cols-[320px_1fr]">
      <div className="relative -mx-4 grid h-[268px] place-items-center overflow-hidden bg-ink md:mx-0 md:h-auto md:self-start md:rounded-md">
        {/* 포스터 자리는 `PosterImage`가 진다(2026-09-23) — URL이 없을 때와 불러오기가 실패했을
            때를 구분하지 않고 같은 자리를 지킨다. 손으로 그린 `포스터 준비 중` 상자는 URL이
            없는 경우만 다뤄, 이미지가 깨지면 그대로 깨진 이미지가 남았다. 흐린 배경은 URL이
            있을 때만 깔린다 — 같은 URL이라 이미지가 실패하면 배경도 비고, 그때는 `bg-ink`가
            그대로 보인다. */}
        {performance.posterUrl && <div aria-hidden="true" className="absolute inset-0 scale-125 bg-cover bg-center opacity-45 blur-xl" style={{ backgroundImage: `url(${performance.posterUrl})` }} />}
        <PosterImage src={performance.posterUrl} alt={`${performance.title} 포스터`} width={320} height={480} className="relative aspect-[2/3] h-[236px] w-auto rounded-md bg-soft object-cover shadow-md md:h-auto md:w-full" />
      </div>

      <div className="flex min-w-0 flex-col gap-5">
        <header>
          {/* 거래 방식은 스크롤하기 전에 보여야 한다. 가격 아래 블록까지 내려와야 자동인하인 줄
              알면, 첫 화면에서는 일반 매물과 구분되지 않는다. 바닥에 닿아도 방식은 그대로라
              배지는 남긴다. */}
          <div className="flex flex-wrap gap-1.5">
            <span className={`inline-flex rounded-pill px-2.5 py-1 text-xs font-bold ${available ? 'bg-green-soft text-brand-green' : 'bg-soft text-ink-secondary'}`}>{statusLabel[listing.status]}</span>
            {dutch && <span className="inline-flex rounded-pill border border-orange bg-orange-soft px-2.5 py-1 text-xs font-bold text-ink">자동인하</span>}
          </div>
          <p className="mt-3 text-xs font-bold text-brand-green">{genreLabel(performance.genre)}</p>
          <h2 className="mt-1 text-xl font-extrabold tracking-[-0.035em] text-ink">{performanceTitle(performance.title, performance.venueName)}</h2>
          <p className="mt-2 text-sm text-ink-secondary">{dateTime.format(new Date(listing.sessionStartsAt))} · {performance.venueName}</p>
        </header>

        <div>
          <p className="text-sm text-ink-secondary line-through">1매 정가 {won(listing.faceValue)}</p>
          <p className="flex items-baseline gap-2"><strong key={listing.currentUnitPrice} className={`text-2xl font-extrabold text-ink tabular-nums ${dropNotice ? 'price-drop' : ''}`}>{won(listing.currentUnitPrice)}</strong><span className="text-sm font-bold text-brand-green">-{discountRate}%</span><span className="text-xs text-ink-secondary">1매 기준</span></p>
          {dutch && <DutchPriceBlock dutch={dutch} pricedAt={listing.pricedAt} onDue={refresh} />}
          <p role="status" className="sr-only">{dropNotice}</p>
        </div>

        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <div className="rounded-md bg-soft p-3 sm:col-span-2"><dt className="text-xs text-ink-secondary">좌석</dt><dd className="mt-0.5 text-sm font-semibold text-ink">{seat}</dd></div>
          <div className="rounded-md bg-soft p-3"><dt className="text-xs text-ink-secondary">매수</dt><dd className="mt-0.5 text-sm font-semibold text-ink">{listing.quantity}매{listing.sellerAttestedAdjacent ? ' · 연석 보증' : ''}</dd></div>
        </dl>

        <section aria-labelledby="delivery-title" className="flex flex-col gap-2">
          <h3 id="delivery-title" className="text-base font-extrabold text-ink">양도 방식</h3>
          <div className="flex flex-wrap gap-2">{listing.delivery.map((method, index) => { const info = deliveryInfo[method]; const selected = index === deliveryIndex; return <button key={method} type="button" aria-pressed={selected} onClick={() => setDeliveryIndex(index)} className={`flex min-h-[52px] min-w-[120px] flex-1 flex-col items-center justify-center rounded-md border-2 px-3 py-2 ${selected ? 'border-green-deep bg-green-soft' : 'border-line bg-surface'}`}><strong className="text-sm text-ink">{info.label}</strong><span className="text-xs text-ink-secondary">{info.hint}</span></button> })}</div>
        </section>

        {listing.description && <section className="rounded-md bg-soft p-4"><h3 className="text-sm font-bold text-ink">판매자 설명</h3><p className="mt-1 whitespace-pre-wrap text-sm text-ink-secondary">{listing.description}</p></section>}

        <section aria-labelledby="seller-title" className="rounded-md border border-line bg-surface p-4">
          <h3 id="seller-title" className="text-xs text-ink-secondary">판매자</h3>
          {listing.sellerId && <Link to={`/users/${listing.sellerId}`} className="inline-flex min-h-11 items-center font-bold text-brand-green">판매자 프로필 보기</Link>}
          <div className="mt-1 flex items-center justify-between gap-3"><strong className="text-sm text-ink">{listing.sellerNickname}</strong>{/* 쌓인 평점과 "아직 평점이 없음"은 다른 값이다. 둘을 같은 브랜드 초록으로 쓰면
                  실적이 없는 것이 좋은 평점처럼 보인다 — 돈을 보내기 전에 판매자를 판단하는
                  자리라 특히 그렇다. 나쁘다는 뜻도 아니므로 경고색이 아니라 중립으로 둔다. */}
              {listing.sellerReviewScore === null
                ? <span className="text-sm font-semibold text-ink-secondary">첫 거래 판매자</span>
                : <span className="text-sm font-bold text-brand-green">★ {listing.sellerReviewScore.toFixed(1)}</span>}</div>
        </section>

        <dl className="rounded-md bg-soft p-4">
          <div className="flex justify-between gap-4 text-sm"><dt className="text-ink-secondary">티켓 금액</dt><dd className="font-semibold text-ink">{won(listing.currentUnitPrice)} × {listing.quantity}매</dd></div>
          {/* 배송을 제공하지 않으므로 0원 줄을 그리지 않는다(frontend/CLAUDE.md).
              PriceBreakdown·ApiCheckoutPage는 이미 같은 조건으로 막고 있었고 여기만 빠져 있었다. */}
          {(selectedDeliveryInfo?.fee ?? 0) > 0 && <div className="mt-2 flex justify-between gap-4 text-sm"><dt className="text-ink-secondary">배송비</dt><dd className="font-semibold text-ink">{won(selectedDeliveryInfo!.fee)}</dd></div>}
          <div className="mt-3 flex items-baseline justify-between gap-4 border-t border-line pt-3"><dt className="text-sm font-bold text-ink">결제 금액</dt><dd className="text-xl font-extrabold text-ink">{won(total)}</dd></div>
        </dl>

        <div className="rounded-md bg-green-soft p-4 text-sm"><b className="text-brand-green">KETIT 에스크로 안전결제</b><p className="mt-1 text-xs text-ink">결제 대금은 구매확정까지 KETIT이 보관해요.</p></div>

        {/* 내 매물에 결제·가격제안 버튼을 띄우지 않는다. 서버가 어차피 거절하지만,
            누를 수 없는 것을 큰 주 버튼으로 보여 주면 그게 왜 안 되는지를 사용자가
            눌러 본 뒤에야 알게 된다. */}
        {mine ? <p role="status" className="rounded-md bg-soft p-4 text-center text-sm font-bold text-ink-secondary">내가 등록한 매물이에요. <Link className="underline" to="/my/listings">판매 관리</Link>에서 수정하거나 받은 제안을 볼 수 있어요.</p>
        : available ? <div className="flex flex-col gap-2">
          {/* 자동인하가 성립하는 이유를 버튼 바로 위에서 한 번 말한다. 기다리면 싸지는 것만 보이면
              기다리는 쪽이 늘 옳아 보인다 — 그 사이 다른 사람이 산다는 쪽이 이 방식의 절반이다. */}
          {dropping && <p className="text-center text-xs text-ink-secondary">기다리면 더 내려가지만, 그 전에 다른 사람이 살 수 있어요.</p>}
          <div className={`grid gap-2 ${listing.offerAvailable ? 'sm:grid-cols-2' : ''}`}>
          {listing.offerAvailable && <Link to={`/tickets/${listing.listingId}/offers`} className="flex min-h-[52px] items-center justify-center rounded-md border border-line bg-surface px-4 text-sm font-bold text-ink">가격제안{listing.remainingOfferCount === null ? '' : ` · ${listing.remainingOfferCount}회 남음`}</Link>}
          <Link to={`/checkout/${listing.listingId}`} className="flex min-h-[52px] items-center justify-center rounded-md bg-ink px-4 text-base font-bold text-surface">{dropping ? `지금 ${won(total)}에 안전결제` : `${won(total)} 안전결제`}</Link>
          </div>
          {/* 기다리는 쪽의 행동. 안내문이 "기다리면 내려간다"고만 하면 기다리는 방법은 새로고침뿐이다.
              가격이 내려갈 때마다 자동구매 매칭이 돈다(LIST-DUTCH-004) — 자동인하와 맞물리는 곳이 여기다. */}
          {dropping && <Link to={`/agents?listing=${listing.listingId}`} className="flex min-h-11 items-center justify-center text-sm font-bold text-ink underline underline-offset-4">원하는 가격이 되면 자동구매</Link>}
        </div> : <p role="status" className="rounded-md bg-soft p-4 text-center text-sm font-bold text-ink-secondary">현재 {statusLabel[listing.status]} 상태라 구매할 수 없어요.</p>}
      </div>
    </div>
  </div>
}
