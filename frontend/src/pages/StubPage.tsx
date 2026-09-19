export default function StubPage({ title, note }: { title: string; note: string }) {
  return (
    <div className="flex flex-col gap-3">
      {/* 백바가 같은 제목을 그린다(`/my/accounts` → `정산 계좌`). */}
      <h1 className="sr-only">{title}</h1>
      <p className="rounded-lg border border-line bg-surface p-5 text-sm leading-relaxed text-ink-secondary">
        {note}
      </p>
    </div>
  )
}
