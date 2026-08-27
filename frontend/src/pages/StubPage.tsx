export default function StubPage({ title, note }: { title: string; note: string }) {
  return (
    <div className="flex flex-col gap-3">
      <h1 className="text-2xl font-bold text-ink">{title}</h1>
      <p className="rounded-lg border border-line bg-surface p-5 text-sm leading-relaxed text-ink-secondary">
        {note}
      </p>
    </div>
  )
}
