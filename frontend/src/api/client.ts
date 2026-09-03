const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '')

export type ApiErrorBody = {
  code?: string
  message?: string
  fieldErrors?: ApiFieldError[]
}

export type ApiFieldError = { field: string; code: string; message: string }

const errorMessages: Record<string, string> = {
  UNAUTHENTICATED: '로그인이 만료되었습니다. 다시 로그인해주세요.',
  FORBIDDEN: '이 작업을 수행할 권한이 없습니다.',
  VERSION_CONFLICT: '다른 곳에서 정보가 변경되었습니다. 최신 내용을 다시 불러와주세요.',
  PRICE_CHANGED: '결제 중 가격이 변경되었습니다. 최신 가격을 확인해주세요.',
  LISTING_NOT_AVAILABLE: '다른 구매자가 먼저 구매했거나 현재 구매할 수 없는 매물입니다.',
  SELF_PURCHASE_FORBIDDEN: '본인이 등록한 매물은 구매할 수 없습니다.',
  RESERVATION_EXPIRED: '제안가 결제 예약 시간이 만료되었습니다.',
  PRICE_OFFER_NOT_PAYABLE: '현재 결제할 수 없는 가격제안입니다.',
  PAYMENT_DECLINED: '카드 승인이 거절되었습니다. 결제수단을 확인해주세요.',
  POINTS_INSUFFICIENT: '사용 가능한 포인트가 변경되었습니다. 잔액을 다시 확인해주세요.',
  AMOUNT_MISMATCH: '결제 금액이 변경되었습니다. 결제 정보를 다시 확인해주세요.',
  PROVIDER_RESULT_UNKNOWN: '결제 결과를 확인 중입니다. 중복 결제하지 말고 잠시 기다려주세요.',
  RATE_LIMITED: '요청이 너무 많습니다. 잠시 후 다시 시도해주세요.',
  NETWORK_ERROR: '서버에 연결할 수 없습니다. 잠시 후 다시 시도해주세요.',
}

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly fieldErrors: ApiFieldError[]

  constructor(
    status: number,
    code: string,
    message: string,
    fieldErrors: ApiFieldError[] = [],
  ) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.fieldErrors = fieldErrors
  }

  get userMessage(): string {
    return errorMessages[this.code] ?? this.message
  }

  fieldMessage(field: string): string | undefined {
    return this.fieldErrors.find((item) => item.field === field)?.message
  }
}

export type Page<T> = { items: T[]; nextCursor: string | null; hasNext: boolean }
export type QueryValue = string | number | boolean | null | undefined | readonly (string | number)[]

export function toQuery(params: Record<string, QueryValue>): string {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue
    if (Array.isArray(value)) {
      if (value.length) query.set(key, value.join(','))
    } else {
      query.set(key, String(value))
    }
  }
  const serialized = query.toString()
  return serialized ? `?${serialized}` : ''
}

export function createIdempotencyKey(): string {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

type RequestOptions = Omit<RequestInit, 'body'> & {
  body?: unknown
  token?: string | null
  idempotencyKey?: string
  skipAuthRefresh?: boolean
}

type RefreshAccessToken = () => Promise<string | null>
let refreshAccessToken: RefreshAccessToken | null = null
let refreshInFlight: Promise<string | null> | null = null

export function configureAuthRefresh(handler: RefreshAccessToken | null): void {
  refreshAccessToken = handler
  if (!handler) refreshInFlight = null
}

/** 401 응답과 만료 타이머가 공유하는 유일한 토큰 갱신 진입점이다. */
export function refreshAuthSession(): Promise<string | null> {
  if (!refreshAccessToken) return Promise.resolve(null)
  refreshInFlight ??= Promise.resolve()
    .then(() => refreshAccessToken?.() ?? null)
    .finally(() => { refreshInFlight = null })
  return refreshInFlight
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers = new Headers(options.headers)
  headers.set('Accept', 'application/json')
  if (options.body !== undefined && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json')
  }
  if (options.token) headers.set('Authorization', `Bearer ${options.token}`)
  if (options.idempotencyKey) headers.set('Idempotency-Key', options.idempotencyKey)

  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers,
      body:
        options.body === undefined || options.body instanceof FormData
          ? options.body
          : JSON.stringify(options.body),
    })
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', '서버에 연결할 수 없습니다. 잠시 후 다시 시도해주세요.')
  }

  if (response.status === 204) return undefined as T
  const payload = (await response.json().catch(() => null)) as (ApiErrorBody & T) | null
  if (!response.ok) {
    if (response.status === 401 && options.token && !options.skipAuthRefresh && refreshAccessToken) {
      const nextToken = await refreshAuthSession()
      if (nextToken) return apiRequest<T>(path, { ...options, token: nextToken, skipAuthRefresh: true })
    }
    throw new ApiError(
      response.status,
      payload?.code ?? 'UNKNOWN_ERROR',
      payload?.message ?? `요청 처리에 실패했습니다. (${response.status})`,
      payload?.fieldErrors ?? [],
    )
  }
  if (payload === null) {
    throw new ApiError(0, 'INVALID_RESPONSE', '서버 응답을 확인할 수 없습니다. 잠시 후 다시 시도해주세요.')
  }
  return payload as T
}
