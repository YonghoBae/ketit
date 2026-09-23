import { API_BASE_URL } from '../../api/client'

const THUMBNAIL_WIDTHS = [96, 160, 240, 320, 480, 640, 960] as const

/** 서버가 관리하는 원격 포스터만 변환한다. 번들·data URL·로컬 목업은 그대로 둔다. */
export function canOptimizePoster(src?: string | null): src is string {
  return Boolean(src && /^https?:\/\//i.test(src))
}

/** KOPIS가 과거에 준 HTTP URL은 HTTPS 배포 화면에서 혼합 콘텐츠로 차단되므로 승격한다. */
export function posterOriginalUrl(src: string): string {
  return src.replace(/^http:\/\/(www\.)?kopis\.or\.kr(?=\/)/i, 'https://www.kopis.or.kr')
}

/** 배포 JVM의 KOPIS TLS 호환 문제를 피한다. 실제 브라우저 요청은 HTTPS API 프록시로 전송된다. */
export function posterProxySourceUrl(src: string): string {
  return src.replace(/^https?:\/\/(www\.)?kopis\.or\.kr(?=\/)/i, 'http://www.kopis.or.kr')
}

export function posterImageUrl(src: string, width: number, format: 'webp' | 'jpeg' = 'webp'): string {
  if (!canOptimizePoster(src)) return src
  const query = new URLSearchParams({ url: posterProxySourceUrl(src), width: String(width), format })
  return `${API_BASE_URL}/api/poster-images?${query}`
}

export function posterWidths(renderedWidth?: number): number[] {
  if (!renderedWidth || renderedWidth <= 0) return [240, 320, 480, 640]
  const max = renderedWidth * 2
  const candidates = THUMBNAIL_WIDTHS.filter((width) => width <= max)
  const next = THUMBNAIL_WIDTHS.find((width) => width > max)
  return [...candidates, ...(next ? [next] : [])]
}

export function posterSrcSet(src: string, widths: number[], format: 'webp' | 'jpeg'): string {
  return widths.map((width) => `${posterImageUrl(src, width, format)} ${width}w`).join(', ')
}

const preloading = new Map<string, HTMLImageElement>()

/** 데이터 응답 직후 중앙 포스터를 먼저 요청해 React가 카드 DOM을 만들 때까지 기다리지 않는다. */
export function preloadPoster(src?: string | null): void {
  if (!canOptimizePoster(src) || preloading.has(src) || typeof Image === 'undefined') return
  const image = new Image()
  preloading.set(src, image)
  image.fetchPriority = 'high'
  image.decoding = 'async'
  image.sizes = '(max-width: 640px) 78vw, (max-width: 1100px) 38vw, 320px'
  image.srcset = posterSrcSet(src, [320, 480, 640], 'jpeg')
  image.src = posterImageUrl(src, 640, 'jpeg')
  const release = () => preloading.delete(src)
  image.onload = release
  image.onerror = release
}
