import { discountPct, won } from '../../data/mockData'

type Props = {
  listPrice: number
  price: number
  deliveryFee: number
  deliveryLabel: string
}

export default function PriceBreakdown({
  listPrice,
  price,
  deliveryFee,
  deliveryLabel,
}: Props) {
  // 할인율은 저장 값이 아니라 정가·판매가에서 계산한다 (마켓 카드와 같은 함수).
  const rows = [
    { label: '정가', value: won(listPrice), strike: true },
    { label: '티켓 금액', value: `${won(price)} (${discountPct(listPrice, price)}% 할인)` },
    ...(deliveryFee > 0 ? [{ label: '배송비', value: `${won(deliveryFee)} (${deliveryLabel})` }] : []),
    { label: '플랫폼 중개 수수료', value: '0원 (수수료 무료)' },
  ]

  return (
    <dl className="flex flex-col gap-2 rounded-md bg-soft p-4">
      {rows.map((row) => (
        <div key={row.label} className="flex items-baseline justify-between gap-4">
          <dt className="text-sm text-ink-secondary">{row.label}</dt>
          <dd
            className={`text-sm font-semibold ${
              row.strike ? 'text-ink-secondary line-through' : 'text-ink'
            }`}
          >
            {row.value}
          </dd>
        </div>
      ))}
      <div className="mt-1 flex items-baseline justify-between gap-4 border-t border-line pt-3">
        <dt className="text-sm font-semibold text-ink">결제 금액</dt>
        <dd className="text-xl font-bold text-ink">{won(price + deliveryFee)}</dd>
      </div>
    </dl>
  )
}
