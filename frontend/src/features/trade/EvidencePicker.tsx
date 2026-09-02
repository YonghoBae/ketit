import FileAttachment from '../common/FileAttachment'
import { attachmentPolicies } from '../common/attachmentPolicy'

export default function EvidencePicker({ value, onChange }: {
  value: File[]
  onChange: (files: File[]) => void
}) {
  return <FileAttachment label="증빙 파일" value={value} onChange={onChange}
    rules={attachmentPolicies.dispute} hint="JPEG·PNG / MP4 · 영상 30초 이하" />
}
