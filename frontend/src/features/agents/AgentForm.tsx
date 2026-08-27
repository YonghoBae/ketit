import { useState } from 'react'
import type { AgentDraft, PayMode } from '../../data/mockData'

const quantities = ['1매', '2매', '3매', '4매']
const seatGrades = ['VIP석 / R석', 'S석 이상', '전체 등급']

const field =
  'min-h-[44px] rounded-md border border-line bg-surface px-3 text-base text-ink focus:border-green focus:outline-none'

export default function AgentForm({
  onSubmit,
}: {
  onSubmit: (draft: AgentDraft) => void
}) {
  const [title, setTitle] = useState('')
  const [quantityLabel, setQuantityLabel] = useState('1매')
  const [seatGrade, setSeatGrade] = useState('VIP석 / R석')
  const [maxPrice, setMaxPrice] = useState('150000')
  const [payMode, setPayMode] = useState<PayMode>('AUTO_PAY')
  const [error, setError] = useState('')

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!title.trim()) {
      setError('공연명을 입력해주세요.')
      return
    }
    const price = Number(maxPrice)
    if (!Number.isFinite(price) || price <= 0) {
      setError('상한가를 1원 이상으로 입력해주세요.')
      return
    }
    setError('')
    onSubmit({ title: title.trim(), quantityLabel, seatGrade, maxPrice: price, payMode })
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4 rounded-md bg-surface p-5">
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold text-ink">공연명 (KOPIS 연동)</span>
        <input
          className={field}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="예: 지킬앤하이드"
        />
      </label>

      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold text-ink">구매 수량</span>
        <select
          className={field}
          value={quantityLabel}
          onChange={(e) => setQuantityLabel(e.target.value)}
        >
          {quantities.map((q) => (
            <option key={q}>{q}</option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-semibold text-ink">좌석 등급</span>
        <select
          className={field}
          value={seatGrade}
          onChange={(e) => setSeatGrade(e.target.value)}
        >
          {seatGrades.map((g) => (
            <option key={g}>{g}</option>
          ))}
        </select>
      </label>

      <div className="flex flex-col gap-1.5">
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold text-ink">최대 희망 단가 (1매당 상한선)</span>
          <input
            className={field}
            type="number"
            min={1}
            aria-describedby="max-price-hint"
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
          />
        </label>
        <span id="max-price-hint" className="text-xs text-ink-secondary">정가 이하 금액만 등록할 수 있어요.</span>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm font-semibold text-ink">구매 및 결제 방식</legend>
        {(
          [
            ['AUTO_PAY', '자동 결제 (AUTO_PAY)', '조건 충족 매물 발견 즉시 등록 카드로 자동 승인'],
            ['NOTIFY_ONLY', '알림 전용 (NOTIFY_ONLY)', '매칭 시 알림만 보내고 직접 결제'],
          ] as const
        ).map(([value, label, hint]) => (
          <label key={value} className="flex min-h-[44px] items-start gap-2.5 rounded-md bg-soft p-3">
            <input
              type="radio"
              name="payMode"
              value={value}
              checked={payMode === value}
              onChange={() => setPayMode(value)}
              className="mt-1 accent-[#0ea668]"
            />
            <span>
              <span className="block text-sm font-semibold text-ink">{label}</span>
              <span className="block text-xs text-ink-secondary">{hint}</span>
            </span>
          </label>
        ))}
      </fieldset>

      {error && (
        <p role="alert" className="rounded-md bg-orange-soft px-4 py-3 text-sm font-semibold text-ink">
          {error}
        </p>
      )}

      <button
        type="submit"
        className="min-h-[52px] rounded-md bg-green-deep text-base font-bold text-surface transition-colors hover:bg-green"
      >
        조건 등록하기
      </button>
    </form>
  )
}
