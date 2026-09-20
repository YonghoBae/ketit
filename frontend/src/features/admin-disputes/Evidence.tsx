import { useEffect, useRef, useState } from 'react'
import type { DisputeEvidence } from '../../api'
import Button from '../common/Button'
import { AttachmentPreview } from '../common/FileAttachment'
import type { AdminDisputeApi } from './api'
import { AdminError } from './shared'

export default function Evidence({ api, token, disputeId, item }: { api: AdminDisputeApi; token: string; disputeId: number; item: DisputeEvidence }) {
  const [file, setFile] = useState<File | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  const live = useRef(true)
  const download = useRef<HTMLAnchorElement>(null)
  useEffect(() => { live.current = true; return () => { live.current = false } }, [])
  useEffect(() => {
    if (!file) return
    const next = URL.createObjectURL(file)
    if (download.current) download.current.href = next
    return () => URL.revokeObjectURL(next)
  }, [file])
  async function load() {
    if (lock.current) return
    lock.current = true; setBusy(true); setError(null)
    try {
      const blob = await api.evidence(token, disputeId, item.id)
      if (live.current) setFile(new File([blob], item.originalName, { type: item.mimeType }))
    } catch (e) { if (live.current) setError(e) }
    finally { lock.current = false; if (live.current) setBusy(false) }
  }
  return <li className="min-w-0 rounded-md border border-line p-3">
    <p className="break-all text-sm">{item.originalName} · {(item.size / 1024 / 1024).toFixed(1)} MB</p>
    <div className="mt-3 flex flex-wrap items-center gap-3">
      {file && <AttachmentPreview file={file} />}
      <Button variant="secondary" busy={busy} onClick={() => void load()}>{busy ? '증빙 조회 중' : file ? '증빙 다시 조회' : '증빙 확인'}</Button>
      {file && <a ref={download} download={item.originalName} className="underline">파일 다운로드</a>}
    </div>
    {!!error && <AdminError error={error} retry={() => void load()} />}
  </li>
}
