import type { ReactNode } from 'react'
import { ApiError } from '../../api'
import { fieldLabels } from './fieldLabels'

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
 * 서버가 준 필드 오류. 필드명은 공용 사전(`fieldLabels`)으로 옮기고, `labels`는 그 화면에서만
 * 다르게 불러야 할 때 덮어쓴다. 사전에 없는 필드는 `listingVersion` 같은 영문 이름을 보여주는
 * 대신 메시지만 남긴다 — 사용자에게 아무 뜻도 없는 내부 식별자다.
 */
export function FieldErrors({ error, labels }: { error: unknown; labels?: Record<string, string> }) {
  if (!(error instanceof ApiError) || error.fieldErrors.length === 0) return null
  return <ul className="rounded-md bg-orange-soft p-3 text-sm text-ink" aria-label="입력 오류">{error.fieldErrors.map((item) => {
    const label = labels?.[item.field] ?? fieldLabels[item.field]
    return <li key={`${item.field}-${item.code}`}>{label ? <><b>{label}</b>: {item.message}</> : item.message}</li>
  })}</ul>
}
