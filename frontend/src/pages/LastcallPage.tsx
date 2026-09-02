import { EmptyNote } from '../features/my/ui'

/** Route handoff for #92; no uncontracted calendar data or popularity API. */
export default function LastcallPage() {
  return <section className="grid gap-5" aria-labelledby="lastcall-title">
    <div><h1 id="lastcall-title" className="text-2xl font-extrabold">라스트콜</h1><p className="mt-2 text-sm text-ink-secondary">가까워진 공연, 아직 만날 수 있는 티켓.</p></div>
    <EmptyNote hint="지금은 티켓 검색에서 공연을 찾아보세요." action={{ label: '티켓 검색', to: '/search' }}>라스트콜을 준비하고 있어요</EmptyNote>
  </section>
}
