import { useEffect, useId, useRef, useState } from 'react'
import Button from './Button'
import { needsPreparing, prepareAttachments, validateAttachmentBytes, validateAttachments, type AttachmentRule } from './attachmentPolicy'
import { CameraIcon } from '../../AppShell/icons'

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

export function AttachmentPreview({ file, compact = false }: { file: File; compact?: boolean }) {
  const media = useRef<HTMLImageElement & HTMLVideoElement>(null)
  useEffect(() => {
    const url = URL.createObjectURL(file)
    if (media.current) media.current.src = url
    return () => URL.revokeObjectURL(url)
  }, [file])
  const className = `${compact ? 'size-10' : 'size-20'} shrink-0 rounded-md border border-line bg-soft object-cover`
  return file.type.startsWith('video/')
    ? <video ref={media} aria-label={`${file.name} 미리보기`} controls preload="metadata" playsInline className={className} />
    : <img ref={media} alt={file.name} className={className} />
}

/** Controlled selection only. The caller owns multipart submission and server errors. */
export default function FileAttachment({ label, value, onChange, rules, hint, disabled = false, busy = false, error, onRetry, compact = false }: Props) {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const [rejection, setRejection] = useState('')
  const [over, setOver] = useState(false)
  const [preparing, setPreparing] = useState(false)
  // 터치 기기에는 끌어다 놓을 곳이 없다. OS 선택기가 카메라·앨범을 여는 것에 맞춰 부른다.
  const [touch] = useState(() => !!window.matchMedia?.('(pointer: coarse)').matches)
  const video = rules.some((rule) => rule.mimeTypes.some((type) => type.startsWith('video/')))
  const locked = disabled || busy || preparing
  const feedback = [rejection, error].filter(Boolean).join(' ')
  const add = (selected: FileList | File[] | null) => {
    if (locked || !selected?.length) return
    const picked = Array.from(selected)
    // 5MB를 넘는 폰 원본도 받도록 먼저 기기에서 줄인다. 줄일 수 없는 환경이면 비동기 없이 바로 검증한다.
    if (!needsPreparing(picked, rules)) { check(picked); return }
    setPreparing(true)
    void prepareAttachments(picked, rules)
      .then(check, () => check(picked))
      .finally(() => setPreparing(false))
  }
  const check = (added: File[]) => {
    // 한 장만 받는 칸(OCR)은 새로 고르면 바꾼다. 더해 붙이면 늘 개수 초과로 거절돼 `빼기`를 먼저 눌러야 했다.
    const single = rules.reduce((sum, rule) => sum + rule.maxCount, 0) === 1
    const next = single ? added : [...value, ...added]
    // 이름·크기 검사 → 통과하면 앞머리 바이트로 실제 형식 검사. 한 파일이라도 걸리면 이번 선택 전체를 거부한다.
    const problems = validateAttachments(next, rules)
    if (problems.length) { setRejection(problems.join(' ')); return }
    const accept = () => { setRejection(''); onChange(next) }
    // 앞머리를 읽을 만큼 큰 파일이 있을 때만 비동기로 간다 — 작은 파일은 서버 판정에 맡기고 바로 반영한다.
    if (!added.some((file) => file.size >= 12)) { accept(); return }
    // 바이트를 못 읽으면(선택 뒤 원본이 바뀐 모바일 사진 등 NotReadableError) 서버 판정에 맡긴다.
    // catch가 없으면 accept도 setRejection도 불리지 않아 첨부가 조용히 사라진다.
    void validateAttachmentBytes(added, rules)
      .then((byteProblems) => { if (byteProblems.length) setRejection(byteProblems.join(' ')); else accept() })
      .catch(() => accept())
  }
  const dropHandlers = compact || locked ? {} : {
    onDragOver: (event: React.DragEvent) => { event.preventDefault(); setOver(true) },
    onDragLeave: () => setOver(false),
    onDrop: (event: React.DragEvent) => { event.preventDefault(); setOver(false); void add(event.dataTransfer.files) },
  }
  return (
    <fieldset className={compact ? 'contents' : 'min-w-0 space-y-3'} aria-busy={busy || preparing || undefined}>
      <legend className={compact ? 'sr-only' : 'mb-2 text-sm font-bold text-ink'}>{label}</legend>
      <p id={`${id}-hint`} className={compact ? 'sr-only' : 'text-xs leading-relaxed text-ink-secondary'}>
        {rules.map((rule) => `${rule.label} 최대 ${rule.maxCount}개 · 개당 ${rule.maxBytes / (1024 * 1024)}MB`).join(' / ')}
        {hint && ` · ${hint}`}
      </p>
      <input ref={input} id={id} type="file" hidden disabled={locked}
        aria-label={`${label} 선택`} aria-describedby={`${id}-hint${feedback ? ` ${id}-error` : ''}`}
        aria-invalid={!!feedback} accept={rules.flatMap((rule) => [...rule.mimeTypes]).join(',')}
        multiple={rules.reduce((sum, rule) => sum + rule.maxCount, 0) > 1}
        onChange={(event) => { void add(event.target.files); event.target.value = '' }} />
      {compact
        ? <Button id={`${id}-select`} variant="secondary" disabled={locked} onClick={() => input.current?.click()} className="col-start-1 row-start-1 size-12 min-h-12 self-end rounded-full border-transparent! bg-transparent! p-0 text-ink-secondary hover:bg-soft!" aria-label="사진 첨부" aria-describedby={`${id}-hint${feedback ? ` ${id}-error` : ''}`}><svg aria-hidden="true" viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg></Button>
        : <div {...dropHandlers} data-testid="dropzone" className={`grid place-items-center gap-2 rounded-md border-2 border-dashed p-5 text-center transition-colors ${over ? 'border-green-deep bg-green-soft' : 'border-line bg-soft'} ${locked ? 'opacity-60' : ''}`}>
            <CameraIcon className="size-7 text-ink-secondary" />
            {!touch && <p className="text-sm text-ink">{over ? '여기에 놓으세요' : '파일을 여기에 끌어다 놓거나'}</p>}
            <Button id={`${id}-select`} variant="secondary" disabled={locked} onClick={() => input.current?.click()} aria-describedby={`${id}-hint${feedback ? ` ${id}-error` : ''}`}>{touch ? video ? '촬영·앨범에서 선택' : '사진 찍기·앨범에서 선택' : '파일 선택'}</Button>
          </div>}
      <p role="status" className={compact && !busy && !preparing && !value.length ? 'sr-only' : `${compact ? 'col-span-3' : ''} text-xs text-ink-secondary`}>{busy ? '업로드 중입니다.' : preparing ? '사진을 줄이는 중이에요.' : `선택한 파일 ${value.length}개`}</p>
      {value.length > 0 && <ul className={compact ? 'col-span-3 flex gap-2 overflow-x-auto' : 'space-y-2'} aria-label="선택한 파일">
        {value.map((file, index) => <li key={`${file.name}-${file.lastModified}-${index}`} className={`flex min-w-0 items-center gap-3 rounded-md border border-line bg-surface ${compact ? 'shrink-0 gap-2 p-1.5' : 'p-3'}`}>
          <AttachmentPreview file={file} compact={compact} />
          <span className={`min-w-0 text-xs text-ink ${compact ? 'max-w-32 truncate' : 'flex-1 break-all'}`}>{file.name}</span>
          <Button variant="secondary" disabled={locked} aria-label={`${file.name} 빼기`} className={compact ? 'size-9 min-h-9 rounded-full p-0' : undefined} onClick={() => {
            setRejection('')
            onChange(value.filter((_, i) => i !== index))
            document.getElementById(`${id}-select`)?.focus()
          }}>{compact ? '✕' : '빼기'}</Button>
        </li>)}
      </ul>}
      {feedback && <p id={`${id}-error`} role="alert" className={`${compact ? 'col-span-3' : ''} rounded-md bg-orange-soft p-3 text-xs text-ink`}>{feedback}</p>}
      {error && onRetry && <Button variant="secondary" disabled={locked} onClick={onRetry}>다시 업로드</Button>}
    </fieldset>
  )
}
