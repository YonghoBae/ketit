/** 원본 `.setup-total .line` · `.threshold-row` 공통 줄. */
export default function SummaryLine({
  label,
  value,
  total,
}: {
  label: string
  value: React.ReactNode
  total?: boolean
}) {
  return (
    <div
      className={`flex items-start justify-between gap-4 border-t border-line-subtle py-2.5 first:border-t-0 ${
        total ? 'text-base' : 'text-sm'
      }`}
    >
      <span className="text-ink-secondary">{label}</span>
      <b className={`text-right font-bold ${total ? 'text-brand-green' : 'text-ink'}`}>
        {value}
      </b>
    </div>
  )
}
