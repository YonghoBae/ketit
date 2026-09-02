import { useState } from 'react'
import { cardClass } from '../../features/my/ui'
import { settlementAccount } from '../../data/mockData'
import { useStore } from '../../data/store'

const field =
  'min-h-[44px] w-full rounded-sm border border-line bg-surface px-3 text-sm text-ink focus:border-green focus:outline-none'

const blank = { brand: '', last4: '', holder: '', expires: '' }

/**
 * 원본 `payment-methods` 5532.
 * **카드 원문·CVC는 어디에도 그리지 않는다.** fixture의 마스킹 표기만 쓴다 —
 * 카드 원문을 요구하는 취소 API를 쓸 수 없어 환불이 계좌 이체로 설계된 바로 그 이유다.
 */
export default function PaymentMethodsPage() {
  const { paymentMethods, addPaymentMethod } = useStore()
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState(blank)
  const [error, setError] = useState('')

  function save(e: React.FormEvent) {
    e.preventDefault()
    const last4 = draft.last4.replace(/\D/g, '')
    if (!draft.brand.trim() || last4.length !== 4 || !draft.holder.trim() || !draft.expires.trim()) {
      setError('카드사 · 뒤 4자리 · 명의자 · 유효기간을 모두 입력해주세요.')
      return
    }
    // 저장하는 건 마스킹된 표기뿐이다. 카드 번호 원문도 CVC도 받지 않는다.
    addPaymentMethod({
      label: `${draft.brand.trim()} •••• ${last4}`,
      brand: draft.brand.trim().toUpperCase(),
      editionLabel: 'GETIT PAY',
      maskedNumber: `•••• •••• •••• ${last4}`,
      holder: draft.holder.trim().toUpperCase(),
      expires: draft.expires.trim(),
      primary: false,
    })
    setDraft(blank)
    setAdding(false)
    setError('')
  }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="sr-only">결제 수단 & 정산 계좌</h1>

      <section>
        <div className="mb-2 flex items-center justify-between gap-2 px-1">
          <h2 className="text-sm font-bold text-ink">
            등록된 결제 카드 ({paymentMethods.length})
          </h2>
          <button
            type="button"
            onClick={() => {
              setAdding((v) => !v)
              setError('')
            }}
            aria-expanded={adding}
            className="min-h-[44px] px-2 text-sm font-bold text-green-deep"
          >
            + 카드 추가
          </button>
        </div>

        {adding && (
          <form onSubmit={save} noValidate className={`${cardClass} mb-3 flex flex-col gap-3`}>
            <p className="text-xs leading-relaxed text-ink-secondary">
              카드 번호 원문과 보안코드(CVC)는 입력받지도, 저장하지도 않아요. 뒤 4자리만
              마스킹 표기로 보관합니다.
            </p>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-bold text-ink-secondary">카드사</span>
              <input
                className={field}
                value={draft.brand}
                onChange={(e) => setDraft({ ...draft, brand: e.target.value })}
                placeholder="예: 국민카드"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-bold text-ink-secondary">카드 번호 뒤 4자리</span>
              <input
                className={field}
                inputMode="numeric"
                maxLength={4}
                value={draft.last4}
                onChange={(e) => setDraft({ ...draft, last4: e.target.value.replace(/\D/g, '') })}
                placeholder="0000"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-bold text-ink-secondary">카드 명의자</span>
              <input
                className={field}
                value={draft.holder}
                onChange={(e) => setDraft({ ...draft, holder: e.target.value })}
                placeholder="KIM SSAFY"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-bold text-ink-secondary">유효기간 (MM/YY)</span>
              <input
                className={field}
                value={draft.expires}
                onChange={(e) => setDraft({ ...draft, expires: e.target.value })}
                placeholder="08/29"
              />
            </label>
            {error && (
              <p role="alert" className="rounded-sm bg-orange-soft px-3 py-2 text-sm font-semibold text-ink">
                {error}
              </p>
            )}
            <button
              type="submit"
              className="min-h-[44px] rounded-sm bg-ink px-3 text-sm font-bold text-surface"
            >
              카드 등록
            </button>
          </form>
        )}
        <ul className="flex flex-col gap-3">
          {paymentMethods.map((method) => (
            <li
              key={method.id}
              className={`rounded-md bg-linear-to-br p-4 shadow-sm ${
                // 원본 `.card-skin-black` / `.card-skin-green` — 둘 다 그라데이션 판이다.
                // 초록 카드는 진초록 → 잉크(거의 검정)로, 밝은 초록 평면 채움을 만들지 않는다.
                method.primary ? 'from-ink to-ink' : 'from-green-deep to-ink'
              }`}
            >
              {/* 원본 `.card-badge-default` — 플레이트 우상단, 칩 옆의 반투명 배지. */}
              <div className="flex items-start justify-between gap-3">
                {/* 원본 `.card-brand-title`: 브랜드와 에디션이 한 줄에 나란히 있다. */}
                <p className="flex min-w-0 items-baseline gap-2 whitespace-nowrap">
                  <span className="text-sm font-extrabold tracking-widest text-surface">
                    {method.brand}
                  </span>
                  <span className="text-xs font-semibold text-surface/70">
                    {method.editionLabel}
                  </span>
                </p>
                <div className="flex shrink-0 items-center gap-2">
                  {method.primary && (
                    <span className="rounded-pill border border-surface/30 bg-surface/20 px-2 py-0.5 text-xs font-bold text-surface">
                      주 결제 카드
                    </span>
                  )}
                  {/* 원본 `.card-chip` — 위아래 어두운 줄이 그어진 금속 칩.
                      `{color.card-gold}`는 카드 아트 전용 토큰이다 (DESIGN.md Colors 규칙 3). */}
                  <span
                    aria-hidden="true"
                    className="relative h-7 w-9 shrink-0 overflow-hidden rounded-sm bg-card-gold"
                  >
                    <span className="absolute inset-x-0 top-1.5 h-px bg-ink/35" />
                    <span className="absolute inset-x-0 bottom-1.5 h-px bg-ink/35" />
                  </span>
                </div>
              </div>
              <p className="mt-5 text-lg font-bold tracking-widest text-surface">
                {method.maskedNumber}
              </p>
              <dl className="mt-4 flex justify-between gap-3 text-xs text-line">
                <div>
                  <dt>CARD HOLDER</dt>
                  <dd className="font-bold text-surface">{method.holder}</dd>
                </div>
                <div className="text-right">
                  <dt>EXPIRES</dt>
                  <dd className="font-bold text-surface">{method.expires}</dd>
                </div>
              </dl>
              {/* 원본 카드 플레이트는 브랜드·번호·홀더·만료뿐이다 — 카드 안에 카드(버튼 블록)를 넣지 않는다. */}
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2 className="mb-2 px-1 text-sm font-bold text-ink">판매 대금 정산 계좌 (에스크로 입금)</h2>
        <div className={`${cardClass} flex items-center justify-between gap-3`}>
          <div className="flex min-w-0 items-center gap-3">
            {/* 원본의 KB 브랜드 원 — `{color.kb-yellow}`도 카드 아트 전용이다. 검정 글자 대비 15.9:1. */}
            <span
              aria-hidden="true"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-pill bg-kb-yellow text-xs font-extrabold text-ink"
            >
              {settlementAccount.bankInitials}
            </span>
            <div className="min-w-0">
              <strong className="block text-sm font-bold text-ink">{settlementAccount.bank}</strong>
              <span className="text-xs text-ink-secondary">
                {settlementAccount.maskedNumber} (예금주: {settlementAccount.holder})
              </span>
            </div>
          </div>
          <span className="shrink-0 rounded-pill bg-green-soft px-2 py-0.5 text-xs font-bold text-green-deep">
            {settlementAccount.verifiedLabel}
          </span>
        </div>
        {/* 원본 안내 카드는 굵은 제목 한 줄로 시작한다. */}
        <div className="mt-4 rounded-md bg-soft p-3">
          <strong className="block text-xs font-extrabold text-ink">
            🔒 안전한 결제 보안 안내
          </strong>
          <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
            등록된 카드는 전자금융거래법 및 PCI-DSS 보안 표준에 따라 암호화 토큰으로 안전하게
            보호됩니다. 환불이 확정되면 카드 취소가 아니라 1원 인증을 마친 이 계좌로 이체해
            드려요. 카드 번호 원문과 보안코드는 GETIT이 저장하지 않습니다.
          </p>
        </div>
      </section>
    </div>
  )
}
