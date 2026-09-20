import type { ReactNode } from 'react'
import { ApiError } from '../../api'

export function LoadingState({ message = '정보를 불러오는 중이에요.' }: { message?: string }) {
  return <p role="status" className="rounded-md bg-surface p-6 text-center text-sm text-ink-secondary">{message}</p>
}

export function ErrorState({
  error,
  title = '요청을 처리하지 못했어요.',
  action,
}: {
  error: unknown
  title?: string
  action?: ReactNode
}) {
  const message = error instanceof ApiError ? error.userMessage : error instanceof Error ? error.message : '잠시 후 다시 시도해주세요.'
  return <div role="alert" className="rounded-md border border-orange-soft bg-surface p-5 text-sm text-ink"><p className="font-bold">{title}</p><p className="mt-1 text-ink-secondary">{message}</p>{action && <div className="mt-3">{action}</div>}</div>
}

/**
 * 서버가 준 필드 오류. `labels`를 주면 필드명을 화면 라벨로 옮긴다 — 없으면 `seatNumbers`
 * 같은 API 필드명이 그대로 사용자에게 보인다.
 */
export function FieldErrors({ error, labels }: { error: unknown; labels?: Record<string, string> }) {
  if (!(error instanceof ApiError) || error.fieldErrors.length === 0) return null
  return <ul className="rounded-md bg-orange-soft p-3 text-sm text-ink" aria-label="입력 오류">{error.fieldErrors.map((item) => <li key={`${item.field}-${item.code}`}><b>{labels?.[item.field] ?? item.field}</b>: {item.message}</li>)}</ul>
}
