import { useState, type ImgHTMLAttributes } from 'react'
import { canOptimizePoster, posterImageUrl, posterOriginalUrl, posterSrcSet, posterWidths } from './posterImageUrl'

type Props = Omit<ImgHTMLAttributes<HTMLImageElement>, 'src'> & {
  src?: string | null
  /**
   * 포스터가 없을 때 읽히는 이름. **보이는 글자가 아니다** — 대체 화면은 아이콘만 그린다.
   * `alt`가 있으면 그쪽이 이긴다.
   */
  fallbackLabel?: string
}

/**
 * 포스터 없음 표시. Lucide `image`(lucide-static v0.544.0, `AppShell/icons.tsx`와 같은 세트,
 * 획 2).
 *
 * **글자를 쓰지 않는다.** 예전에는 `이미지 준비 중`을 11px로 적었는데, 이 컴포넌트가 붙는
 * 상자는 채팅 40px부터 카드 전체 폭까지 있고 그 문구는 한 줄에 82px쯤을 요구한다. 80px 이하
 * 상자에서는 `이미지 준 / 비 중`으로 쪼개졌다(홈 `신규 티켓`의 64px 썸네일에서 실제로
 * 그랬다). 상자 크기를 모르는 공통 컴포넌트가 고정 크기 글자를 그리면 반드시 이렇게 된다.
 *
 * 폭을 상자의 40%로 두고 48px에서 자른다 — `viewBox`만 있고 높이를 주지 않으므로 높이는
 * 내재 비율을 따라간다. 뜻은 `aria-label`이 지고 있어 아이콘은 `aria-hidden`이다.
 */
function FallbackMark() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="w-2/5 max-w-12 text-muted2"
    >
      <rect width="18" height="18" x="3" y="3" rx="2" ry="2" />
      <circle cx="9" cy="9" r="2" />
      <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
    </svg>
  )
}

function PosterImageSource({ src, alt = '', fallbackLabel = '이미지 준비 중', className = '', width, sizes, onError, ...props }: Props) {
  const [failed, setFailed] = useState(false)
  const [useOriginal, setUseOriginal] = useState(false)

  if (!src || failed) {
    return (
      <span
        role="img"
        aria-label={alt || fallbackLabel}
        className={`grid place-items-center bg-soft ${className}`}
      >
        <FallbackMark />
      </span>
    )
  }

  // 홈 한 화면에 포스터가 40장 넘게 붙는다. 전부 한꺼번에 받으면 처음 보이는 배너까지
  // 같이 느려지므로, 화면에 들어올 때 받고 디코딩도 메인 스레드를 막지 않게 한다.
  // 뷰포트 안에 있는 이미지는 lazy여도 즉시 받으므로 첫 화면이 늦어지지 않는다.
  if (!canOptimizePoster(src) || useOriginal) {
    return <img loading="lazy" decoding="async" {...props} width={width} sizes={sizes} src={posterOriginalUrl(src)} alt={alt} className={className} onError={(event) => { setFailed(true); onError?.(event) }} />
  }

  const renderedWidth = typeof width === 'number' ? width : undefined
  const widths = posterWidths(renderedWidth)
  const fallbackWidth = widths.at(-1) ?? 320
  const responsiveSizes = sizes ?? (renderedWidth ? `${renderedWidth}px` : '(max-width: 640px) 45vw, 320px')
  return (
    <picture className="contents">
      <source type="image/webp" srcSet={posterSrcSet(src, widths, 'webp')} sizes={responsiveSizes} />
      <img
        loading="lazy"
        decoding="async"
        {...props}
        width={width}
        sizes={responsiveSizes}
        src={posterImageUrl(src, fallbackWidth, 'jpeg')}
        srcSet={posterSrcSet(src, widths, 'jpeg')}
        alt={alt}
        className={className}
        onError={() => setUseOriginal(true)}
      />
    </picture>
  )
}

/** URL이 없거나 로딩에 실패해도 원래 이미지 영역을 유지하는 공통 공연 이미지. */
export default function PosterImage(props: Props) {
  return <PosterImageSource key={props.src ?? 'empty'} {...props} />
}
