import { useState, type ImgHTMLAttributes } from 'react'

type Props = Omit<ImgHTMLAttributes<HTMLImageElement>, 'src'> & {
  src?: string | null
  fallbackLabel?: string
}

function PosterImageSource({ src, alt = '', fallbackLabel = '이미지 준비 중', className = '', ...props }: Props) {
  const [failed, setFailed] = useState(false)

  if (!src || failed) {
    return (
      <span
        role="img"
        aria-label={alt || fallbackLabel}
        className={`grid place-items-center bg-soft text-center text-[11px] font-semibold text-ink-secondary ${className}`}
      >
        <span className="px-2">{fallbackLabel}</span>
      </span>
    )
  }

  return <img {...props} src={src} alt={alt} className={className} onError={() => setFailed(true)} />
}

/** URL이 없거나 로딩에 실패해도 원래 이미지 영역을 유지하는 공통 공연 이미지. */
export default function PosterImage(props: Props) {
  return <PosterImageSource key={props.src ?? 'empty'} {...props} />
}
