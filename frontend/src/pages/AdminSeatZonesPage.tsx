import { useState } from 'react'
import { ApiError, apiRequest, catalogApi, type PerformanceListItem } from '../api'
import { useAuth } from '../auth/AuthProvider'
import Button from '../features/common/Button'
import { ErrorState } from '../features/common/AsyncState'
import SearchField from '../features/market/SearchField'

const parseZones = (value: string) => value.split('\n').map((item) => item.trim()).filter(Boolean)

export default function AdminSeatZonesPage() {
  const { token } = useAuth()
  const [query, setQuery] = useState('')
  const [items, setItems] = useState<PerformanceListItem[]>([])
  const [selected, setSelected] = useState<PerformanceListItem | null>(null)
  const [zones, setZones] = useState('')
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [notice, setNotice] = useState('')

  async function search() {
    const term = query.trim()
    if (!term) return
    setLoading(true); setError(null); setNotice('')
    try { setItems((await catalogApi.performances({ q: term, limit: 20 })).items) }
    catch (cause) { setError(cause) }
    finally { setLoading(false) }
  }
  async function select(performance: PerformanceListItem) {
    setSelected(performance); setLoading(true); setError(null); setNotice('')
    try {
      const response = await apiRequest<{ performanceId: number; zones: string[] }>(`/api/admin/performances/${performance.id}/seat-zones`, { token: token ?? '' })
      setZones(response.zones.join('\n'))
    } catch (cause) { setError(cause) }
    finally { setLoading(false) }
  }
  async function save() {
    if (!selected) return
    setSaving(true); setError(null); setNotice('')
    try {
      const response = await apiRequest<{ performanceId: number; zones: string[] }>(`/api/admin/performances/${selected.id}/seat-zones`, {
        method: 'PUT', token: token ?? '', body: { zones: parseZones(zones) },
      })
      setZones(response.zones.join('\n')); setNotice(response.zones.length ? '공식 구역 목록을 저장했습니다.' : '공식 구역 목록을 비웠습니다. 판매자는 직접 입력할 수 있습니다.')
    } catch (cause) { setError(cause) }
    finally { setSaving(false) }
  }

  return <main className="mx-auto grid w-full max-w-3xl gap-5 px-4 py-6">
    <header><p className="text-xs font-bold text-brand-green">공연 데이터 관리</p><h1 className="mt-1 text-2xl font-black text-ink">공연 구역 관리</h1><p className="mt-2 text-sm leading-6 text-ink-secondary">공연별 공식 구역을 등록하면 판매등록에서 선택 목록으로 표시됩니다.</p></header>
    <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); void search() }}><SearchField value={query} onChange={setQuery} placeholder="공연명 검색" label="관리할 공연 검색" maxLength={100} /><Button type="submit" busy={loading}>검색</Button></form>
    {error !== null && <ErrorState error={error instanceof ApiError ? error : new ApiError(0, 'UNKNOWN_ERROR', '요청을 처리하지 못했습니다.')} action={<Button variant="secondary" onClick={() => selected ? void select(selected) : void search()}>다시 시도</Button>} />}
    {!selected && items.length > 0 && <ul className="grid gap-2" aria-label="공연 검색 결과">{items.map((item) => <li key={item.id}><button type="button" className="w-full rounded-md border border-line bg-surface p-4 text-left" onClick={() => void select(item)}><b className="block text-ink">{item.title}</b><span className="mt-1 block text-sm text-ink-secondary">{item.venueName ?? '공연장 정보 없음'} · {item.startsOn} ~ {item.endsOn}</span></button></li>)}</ul>}
    {selected && <section className="grid gap-4 rounded-md border border-line bg-surface p-4"><div className="flex items-start justify-between gap-3"><div><h2 className="font-bold text-ink">{selected.title}</h2><p className="text-sm text-ink-secondary">{selected.venueName ?? '공연장 정보 없음'}</p></div><button type="button" className="text-sm font-bold text-brand-green" onClick={() => { setSelected(null); setZones(''); setNotice('') }}>변경</button></div><label className="grid gap-2 text-sm font-bold text-ink">구역 목록<textarea value={zones} onChange={(event) => setZones(event.target.value)} rows={8} maxLength={3099} placeholder={'A구역\nB구역\n1층 플로어'} className="w-full rounded-md border border-line p-3 text-base font-normal" /><span className="text-xs font-normal leading-5 text-ink-secondary">한 줄에 하나씩 입력합니다. 비우고 저장하면 이 공연은 판매자가 직접 입력합니다.</span></label><Button onClick={() => void save()} busy={saving}>{saving ? '저장 중…' : '구역 목록 저장'}</Button>{notice && <p role="status" className="rounded-md bg-green-soft p-3 text-sm font-bold text-brand-green">{notice}</p>}</section>}
  </main>
}
