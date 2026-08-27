import { cardClass } from '../../features/my/ui'
import { paymentMethods, settlementAccount } from '../../data/mockData'

/**
 * 원본 `payment-methods` 5532.
 * **카드 원문·CVC는 어디에도 그리지 않는다.** fixture의 마스킹 표기만 쓴다 —
 * 카드 원문을 요구하는 취소 API를 쓸 수 없어 환불이 계좌 이체로 설계된 바로 그 이유다.
 */
export default function PaymentMethodsPage() {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="sr-only">결제 수단 & 정산 계좌</h1>

      <section>
        <h2 className="mb-2 px-1 text-sm font-bold text-ink">
          등록된 결제 카드 ({paymentMethods.length})
        </h2>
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
        <h2 className="mb-2 px-1 text-sm font-bold text-ink">판매 대금 정산 계좌 (에스크로 입금)</h2>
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
          환불이 확정되면 카드 취소가 아니라 1원 인증을 마친 이 계좌로 이체해 드려요. 카드 번호
          원문과 보안코드는 GETIT이 저장하지 않습니다.
        </p>
      </section>
    </div>
  )
}
