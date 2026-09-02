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
 * 토스페이먼츠 빌링키와 마스킹 정보만 표시하며 카드 원문·CVC는 저장하지 않는다.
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
          <h2 className="text-base font-bold text-ink">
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
              카드 번호 원문과 보안코드(CVC)는 입력받지도, 저장하지도 않아요. 뒤 4자리만 마스킹
              표기로 보관합니다.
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
              <p
                role="alert"
                className="rounded-sm bg-orange-soft px-3 py-2 text-sm font-semibold text-ink"
              >
                {error}
              </p>
            )}
            <button
              type="submit"
              className="min-h-[44px] rounded-md bg-ink px-3 text-sm font-bold text-surface transition-opacity hover:opacity-90"
            >
              카드 등록
            </button>
          </form>
        )}
        <ul className="flex flex-col gap-3">
          {paymentMethods.map((method) => (
            <li
              key={method.id}
              className={`rounded-md p-4 shadow-sm ${
                method.primary ? 'bg-ink' : 'bg-green-deep'
              }`}
            >
              {method.primary && (
                <p className="mb-2 inline-block rounded-pill bg-surface px-2 py-0.5 text-xs font-bold text-ink">
                  주 결제 카드
                </p>
              )}
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-extrabold tracking-widest text-surface">
                    {method.brand}
                  </p>
                  <p className="text-xs font-semibold text-line">{method.editionLabel}</p>
                </div>
                <span aria-hidden="true" className="h-6 w-8 rounded-sm bg-line" />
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
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2 className="mb-2 px-1 text-base font-bold text-ink">판매 대금 정산 계좌 (에스크로 입금)</h2>
        <div className={`${cardClass} flex items-center justify-between gap-3`}>
          <div className="flex min-w-0 items-center gap-3">
            <span
              aria-hidden="true"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-pill bg-soft text-xs font-extrabold text-ink"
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
        <p className="mt-2 rounded-md bg-soft p-3 text-xs leading-relaxed text-ink-secondary">
          이 계좌는 판매대금 정산 전용이에요. 구매 환불은 원 결제를 토스페이먼츠에서 카드
          취소하며, 카드 번호 원문과 보안코드는 KETIT이 저장하지 않습니다.
        </p>
      </section>
    </div>
  )
}
