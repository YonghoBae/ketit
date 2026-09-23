import { API_BASE_URL } from '../../api/client'

const THUMBNAIL_WIDTHS = [96, 160, 240, 320, 480, 640, 960] as const

/** 서버가 관리하는 원격 포스터만 변환한다. 번들·data URL·로컬 목업은 그대로 둔다. */
export function canOptimizePoster(src?: string | null): src is string {
  return Boolean(src && /^https?:\/\//i.test(src))
}

export function posterImageUrl(src: string, width: number, format: 'webp' | 'jpeg' = 'webp'): string {
  if (!canOptimizePoster(src)) return src
  const query = new URLSearchParams({ url: src, width: String(width), format })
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
