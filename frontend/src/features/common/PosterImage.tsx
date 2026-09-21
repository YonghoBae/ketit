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

  // 홈 한 화면에 포스터가 40장 넘게 붙는다. 전부 한꺼번에 받으면 처음 보이는 배너까지
  // 같이 느려지므로, 화면에 들어올 때 받고 디코딩도 메인 스레드를 막지 않게 한다.
  // 뷰포트 안에 있는 이미지는 lazy여도 즉시 받으므로 첫 화면이 늦어지지 않는다.
  return <img loading="lazy" decoding="async" {...props} src={src} alt={alt} className={className} onError={() => setFailed(true)} />
}

/** URL이 없거나 로딩에 실패해도 원래 이미지 영역을 유지하는 공통 공연 이미지. */
export default function PosterImage(props: Props) {
  return <PosterImageSource key={props.src ?? 'empty'} {...props} />
}
