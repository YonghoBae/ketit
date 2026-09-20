import { useState } from 'react'
import { Link } from 'react-router'
import { AdminDisputesView } from './Pages'
import { createAdminPreview } from './preview'

export default function AdminDisputePreview() {
  const [preview] = useState(createAdminPreview)
  const [role, setRole] = useState('ADMIN')
  return <div className="grid gap-5">
    <section className="flex flex-wrap gap-3 rounded-md bg-orange-soft p-4 text-sm" aria-label="미리보기 설정">
      <p className="w-full">관리자 UI 미리보기 · 예시 데이터 전용이며 실제 판정·회원 조회는 발생하지 않습니다. 새로고침 시 초기화됩니다.</p>
      <label>예시 역할 <select value={role} onChange={e => setRole(e.target.value)}><option>ADMIN</option><option>USER</option></select></label>
      <label>오류 시나리오 <select defaultValue="" onChange={e => preview.setFault(e.target.value)}><option value="">정상</option>{['목록', '상세', '주문', '회원', '증빙', '판정', '401', '403', '404', 'version', 'orderVersion'].map(s => <option key={s}>{s}</option>)}</select></label>
      <label><input type="checkbox" onChange={e => preview.setEmpty(e.target.checked)} /> 빈 목록</label>
      <Link to="/design/admin-disputes" className="underline">예시 목록</Link>
    </section>
    {role === 'ADMIN' ? <AdminDisputesView api={preview.api} token="preview-admin" base="/design/admin-disputes" /> : <p role="alert">USER는 관리자 화면에 접근할 수 없습니다.</p>}
  </div>
}
