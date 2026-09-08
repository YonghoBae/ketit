import { useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import HomeDutchSection from './HomeDutchSection'
import { createPreviewLoader, previewDetailPath, type PreviewScenario } from './preview'
import '../../index.css'

export default function PreviewPage() {
  const [scenario, setScenario] = useState<PreviewScenario>('normal')
  const load = useMemo(() => createPreviewLoader(scenario), [scenario])
  return <main className="mx-auto max-w-6xl space-y-6 p-4 pb-24">
    <label className="flex flex-wrap items-center gap-3">검증 상태<select className="rounded-md border p-2" value={scenario} onChange={(event) => setScenario(event.target.value as PreviewScenario)}>
      <option value="normal">진행 중</option><option value="floor">최저가 도달</option><option value="empty">빈 목록</option><option value="error">오류 후 재시도</option><option value="boundary">5초 후 상태 재조회</option>
    </select></label>
    <HomeDutchSection key={scenario} load={load} preview detailPath={previewDetailPath} />
  </main>
}
createRoot(document.getElementById('root')!).render(<BrowserRouter><PreviewPage /></BrowserRouter>)
