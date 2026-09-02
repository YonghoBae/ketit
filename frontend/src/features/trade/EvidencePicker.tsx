import { useEffect, useRef, useState } from 'react'
import { PlusIcon } from '../../AppShell/icons'

/**
 * ESCROW-DISPUTE-003 — 증빙은 이미지 최대 3장(장당 5MB)과 MP4 1개(30초, 20MB)다.
 * 브라우저 기본 파일 입력은 영문 크롬(`Choose Files / No file chosen`)이 그대로
 * 노출되고, 고른 파일을 개별로 뺄 수 없어 하나를 바꾸려면 전부 다시 골라야 했다.
 *
 * 30초 길이는 브라우저에서 재생해봐야 알 수 있어 여기서 막지 않는다.
 * 서버가 거절하고 그 오류를 이 화면이 그린다.
 */
export type Evidence = { file: File; url: string; kind: 'image' | 'video' }

const IMAGE_TYPES = ['image/jpeg', 'image/png']
const VIDEO_TYPE = 'video/mp4'
const MB = 1024 * 1024

export default function EvidencePicker({
  value,
  onChange,
  maxImages,
  maxImageMb,
  maxVideoMb,
}: {
  value: Evidence[]
  onChange: (next: Evidence[]) => void
  maxImages: number
  maxImageMb: number
  maxVideoMb: number
}) {
  const input = useRef<HTMLInputElement>(null)
  const [reject, setReject] = useState('')

  // objectURL은 브라우저가 자동으로 놓지 않는다. 목록에서 사라진 것만 되돌린다.
  const live = useRef<string[]>([])
  useEffect(() => {
    const urls = value.map((e) => e.url)
    live.current.filter((u) => !urls.includes(u)).forEach(URL.revokeObjectURL)
    live.current = urls
  }, [value])
  useEffect(() => () => live.current.forEach(URL.revokeObjectURL), [])

  const images = value.filter((e) => e.kind === 'image')
  const video = value.find((e) => e.kind === 'video')

  const add = (files: FileList | null) => {
    const problems: string[] = []
    let next = [...value]
    for (const file of Array.from(files ?? [])) {
      if (IMAGE_TYPES.includes(file.type)) {
        if (next.filter((e) => e.kind === 'image').length >= maxImages) {
          problems.push(`사진은 ${maxImages}장까지예요`)
        } else if (file.size > maxImageMb * MB) {
          problems.push(`${file.name}은 ${maxImageMb}MB를 넘어요`)
        } else {
          next.push({ file, url: URL.createObjectURL(file), kind: 'image' })
        }
      } else if (file.type === VIDEO_TYPE) {
        if (file.size > maxVideoMb * MB) {
          problems.push(`${file.name}은 ${maxVideoMb}MB를 넘어요`)
        } else {
          // 동영상은 1개뿐이라 새로 고르면 앞의 것을 대체한다.
          next = next.filter((e) => e.kind !== 'video')
          next.push({ file, url: URL.createObjectURL(file), kind: 'video' })
        }
      } else {
        problems.push(`${file.name}은 JPEG · PNG · MP4가 아니에요`)
      }
    }
    setReject(problems.join(' · '))
    onChange(next)
    if (input.current) input.current.value = ''
  }

  const full = images.length >= maxImages && !!video

  return (
    <div className="flex flex-col gap-2">
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,video/mp4"
        multiple
        onChange={(e) => add(e.target.files)}
        className="sr-only"
        aria-label="증빙 파일 선택"
      />

      <ul className="flex flex-wrap gap-2">
        {value.map((item) => (
          <li key={item.url} className="relative">
            {item.kind === 'image' ? (
              <img
                src={item.url}
                alt={item.file.name}
                className="size-20 rounded-md border border-line object-cover"
              />
            ) : (
              <video
                src={item.url}
                muted
                playsInline
                className="size-20 rounded-md border border-line bg-ink object-cover"
              />
            )}
            <button
              type="button"
              onClick={() => onChange(value.filter((e) => e.url !== item.url))}
              aria-label={`${item.file.name} 빼기`}
              className="absolute -right-1.5 -top-1.5 grid size-6 place-items-center rounded-full bg-ink text-surface"
            >
              <svg
                viewBox="0 0 24 24"
                width={12}
                height={12}
                fill="none"
                stroke="currentColor"
                strokeWidth={3}
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </li>
        ))}

        {!full && (
          <li>
            <button
              type="button"
              onClick={() => input.current?.click()}
              className="grid size-20 place-items-center gap-0.5 rounded-md border border-dashed border-line bg-surface text-ink-secondary"
            >
              <PlusIcon className="size-5" />
              <span className="text-[11px] font-semibold">추가</span>
            </button>
          </li>
        )}
      </ul>

      <p className="text-xs text-ink-secondary">
        사진 {images.length}/{maxImages} · 동영상 {video ? 1 : 0}/1
      </p>
      {reject && (
        <p
          role="alert"
          className="rounded-sm bg-orange-soft px-3 py-2 text-xs font-semibold text-ink"
        >
          {reject}
        </p>
      )}
    </div>
  )
}
