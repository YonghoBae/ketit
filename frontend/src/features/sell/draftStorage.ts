import type { ListingDraft } from './listingForm'

/**
 * 판매 등록 초안을 탭 저장소(sessionStorage)에 둔다. 판매자는 좌석을 확인하러 예매 앱으로
 * 자주 나갔다 오는데, 모바일 브라우저는 그 사이 뒤에 둔 탭을 버리고 돌아오면 새로 읽는다 —
 * 초안이 메모리에만 있으면 그때 전부 사라졌다.
 *
 * localStorage가 아니라 sessionStorage인 이유: 탭을 닫으면 끝나는 작성 중 상태이고, 같은
 * 기기의 다른 사람이 다음 날 새 탭에서 남의 초안을 보게 하지 않는다. 키에 회원 id를 넣어
 * 같은 탭에서 계정을 바꿔도 앞 사람의 초안이 뜨지 않게 한다. 담는 것은 좌석·가격·설명 같은
 * 매물 입력뿐이고 계좌·카드·연락처는 이 폼에 없다.
 *
 * 저장소가 막힌 환경(사파리 사생활 보호 모드의 쿼터 0 등)에서는 조용히 메모리 동작으로 물러난다.
 *
 * 등록 제출 중인 초안은 보낸 본문과 멱등키(`submission`)도 함께 둔다(`LIST-REG-009`). 응답을
 * 못 받은 채 새로고침·탭 폐기가 일어나도 돌아와 다시 누르면 같은 키·같은 본문이 나가, 서버에
 * 이미 닿은 첫 요청의 응답이 재생되고 매물이 두 건 생기지 않는다.
 */
/** 결과를 모르는 등록 시도. `fingerprint`는 그때의 입력이고, 입력이 같으면 `payload`·`key`를 그대로 다시 보낸다. */
export type PendingSubmission = { fingerprint: string; payload: Record<string, unknown>; key: string }

export type StoredListingDraft = {
  draft: ListingDraft
  step: number
  negotiable: boolean
  performanceId: number
  /** 수정 화면에서만 쓴다. 매물이 그사이 바뀌었으면(버전이 다르면) 옛 초안을 되살리지 않는다. */
  version: number | null
  /** 새 매물 등록에서만 쓴다. 성공하거나 서버가 결과를 확정(4xx)하면 버린다. */
  submission?: PendingSubmission
}

export const listingDraftKey = (userId: number, listingId?: number) => `ketit:sell-draft:${userId}:${listingId ?? 'new'}`

export function saveListingDraft(key: string, value: StoredListingDraft) {
  try { sessionStorage.setItem(key, JSON.stringify(value)) } catch { /* 저장소를 못 쓰면 메모리 초안만 남는다 */ }
}

export function clearListingDraft(key: string) {
  try { sessionStorage.removeItem(key) } catch { /* 위와 같다 */ }
}

/**
 * 저장된 초안을 읽는다. 모양이 어긋난 값(옛 배포의 필드, 손으로 고친 값)은 기본값의 필드
 * 단위로 걸러 낸다 — 타입이 다른 필드는 버리고 기본값을 쓴다. 통째로 틀리면 null이다.
 */
export function loadListingDraft(key: string, base: ListingDraft, version: number | null): StoredListingDraft | null {
  let parsed: unknown
  try { parsed = JSON.parse(sessionStorage.getItem(key) ?? 'null') } catch { return null }
  if (!parsed || typeof parsed !== 'object') return null
  const stored = parsed as Partial<Record<keyof StoredListingDraft, unknown>>
  if (!stored.draft || typeof stored.draft !== 'object') return null
  if ((stored.version ?? null) !== version) return null
  const raw = stored.draft as Record<string, unknown>
  const draft = { ...base }
  for (const field of Object.keys(base) as (keyof ListingDraft)[]) {
    const value = raw[field]
    if (Array.isArray(base[field]) ? Array.isArray(value) && value.every((item) => typeof item === 'string') : typeof value === typeof base[field]) {
      (draft as Record<string, unknown>)[field] = value
    }
  }
  const submission = pendingSubmission(stored.submission)
  return {
    draft,
    step: Number.isInteger(stored.step) ? stored.step as number : 0,
    negotiable: stored.negotiable === true,
    performanceId: Number.isSafeInteger(stored.performanceId) && (stored.performanceId as number) > 0 ? stored.performanceId as number : 0,
    version,
    ...(submission ? { submission } : {}),
  }
}

/** 모양이 하나라도 어긋나면 버린다 — 반쯤 맞는 키·본문을 보내느니 새 키로 보내는 편이 낫다. */
function pendingSubmission(value: unknown): PendingSubmission | null {
  if (!value || typeof value !== 'object') return null
  const { fingerprint, payload, key } = value as Record<string, unknown>
  if (typeof fingerprint !== 'string' || typeof key !== 'string' || !key) return null
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null
  return { fingerprint, payload: payload as Record<string, unknown>, key }
}
