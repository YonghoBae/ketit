import { useEffect, useId, useRef, useState } from 'react'
import Button from './Button'
import { validateAttachments, type AttachmentRule } from './attachmentPolicy'

type Props = {
  label: string
  value: readonly File[]
  onChange: (files: File[]) => void
  rules: readonly AttachmentRule[]
  hint?: string
  disabled?: boolean
  busy?: boolean
  error?: string
  onRetry?: () => void
  compact?: boolean
}

export function AttachmentPreview({ file }: { file: File }) {
  const media = useRef<HTMLImageElement & HTMLVideoElement>(null)
  useEffect(() => {
    const url = URL.createObjectURL(file)
    if (media.current) media.current.src = url
    return () => URL.revokeObjectURL(url)
  }, [file])
  const className = 'size-20 shrink-0 rounded-md border border-line bg-soft object-cover'
  return file.type.startsWith('video/')
    ? <video ref={media} aria-label={`${file.name} 미리보기`} controls preload="metadata" playsInline className={className} />
    : <img ref={media} alt={file.name} className={className} />
}

/** Controlled selection only. The caller owns multipart submission and server errors. */
export default function FileAttachment({ label, value, onChange, rules, hint, disabled = false, busy = false, error, onRetry, compact = false }: Props) {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const [rejection, setRejection] = useState('')
  const locked = disabled || busy
  const feedback = [rejection, error].filter(Boolean).join(' ')
  const add = (selected: FileList | null) => {
    if (locked || !selected?.length) return
    const next = [...value, ...Array.from(selected)]
    const problems = validateAttachments(next, rules)
    setRejection(problems.join(' '))
    // Reject the entire new selection so a batch is never silently partially submitted.
    if (!problems.length) onChange(next)
  }
  return (
    <fieldset className={compact ? 'contents' : 'min-w-0 space-y-3'} aria-busy={busy || undefined}>
      <legend className={compact ? 'sr-only' : 'mb-2 text-sm font-bold text-ink'}>{label}</legend>
      <p id={`${id}-hint`} className={`${compact ? 'col-span-3' : ''} text-xs leading-relaxed text-ink-secondary`}>
        {rules.map((rule) => `${rule.label} 최대 ${rule.maxCount}개 · 개당 ${rule.maxBytes / (1024 * 1024)}MB`).join(' / ')}
        {hint && ` · ${hint}`}
      </p>
      <input ref={input} id={id} type="file" hidden disabled={locked}
        aria-label={`${label} 선택`} aria-describedby={`${id}-hint${feedback ? ` ${id}-error` : ''}`}
        aria-invalid={!!feedback} accept={rules.flatMap((rule) => [...rule.mimeTypes]).join(',')}
        multiple={rules.reduce((sum, rule) => sum + rule.maxCount, 0) > 1}
        onChange={(event) => { add(event.target.files); event.target.value = '' }} />
      <Button id={`${id}-select`} variant="secondary" disabled={locked} onClick={() => input.current?.click()}
        className={compact ? 'col-start-1 row-start-1 self-end px-3' : ''} aria-label={compact ? '사진 첨부' : undefined}
        aria-describedby={`${id}-hint${feedback ? ` ${id}-error` : ''}`}>
        {compact ? '+' : '파일 선택'}
      </Button>
      <p role="status" className={`${compact ? 'col-span-3' : ''} text-xs text-ink-secondary`}>{busy ? '업로드 중입니다.' : `선택한 파일 ${value.length}개`}</p>
      {value.length > 0 && <ul className={`${compact ? 'col-span-3' : ''} space-y-2`} aria-label="선택한 파일">
        {value.map((file, index) => <li key={`${file.name}-${file.lastModified}-${index}`} className="flex min-w-0 items-center gap-3 rounded-md border border-line bg-surface p-3">
          <AttachmentPreview file={file} />
          <span className="min-w-0 flex-1 break-all text-xs text-ink">{file.name}</span>
          <Button variant="secondary" disabled={locked} aria-label={`${file.name} 빼기`} onClick={() => {
            setRejection('')
            onChange(value.filter((_, i) => i !== index))
            document.getElementById(`${id}-select`)?.focus()
          }}>빼기</Button>
        </li>)}
      </ul>}
      {feedback && <p id={`${id}-error`} role="alert" className={`${compact ? 'col-span-3' : ''} rounded-md bg-orange-soft p-3 text-xs text-ink`}>{feedback}</p>}
      {error && onRetry && <Button variant="secondary" disabled={locked} onClick={onRetry}>다시 업로드</Button>}
    </fieldset>
  )
}
