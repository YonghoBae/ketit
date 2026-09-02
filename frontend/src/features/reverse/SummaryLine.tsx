/** 원본 `.setup-total .line` · `.threshold-row` 공통 줄. */
export default function SummaryLine({
  label,
  value,
  total,
  tinted,
}: {
  label: string
  value: React.ReactNode
  total?: boolean
  /** 통째로 초록을 입은 카드 안. 원본은 합계 줄만 green-line으로 나눈다. */
  tinted?: boolean
}) {
  // 원본 `.threshold-row`는 행을 나누지 않는다 — 합계 줄만 구분선을 갖는다.
  return (
    <div
      className={`flex items-start justify-between gap-4 ${
        total ? 'text-base' : 'text-sm'
      } ${tinted ? (total ? 'mt-1.5 border-t border-green-line py-2.5 pt-3' : 'py-2.5') : 'py-1.5'}`}
    >
      <span className="text-ink-secondary">{label}</span>
      <b className={`text-right font-bold ${total ? 'text-green-deep' : 'text-ink'}`}>
        {value}
      </b>
    </div>
  )
}
