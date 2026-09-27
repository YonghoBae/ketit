import type { SearchFilters } from '../../api/catalog'
import type { Turn } from './chat'

/**
 * 챗봇 대화를 탭 저장소(sessionStorage)에 둔다. 답에 뜬 카드를 눌러 상세에 갔다 뒤로 오면
 * 페이지가 다시 마운트되는데, 대화가 state에만 있어서 전부 사라졌다. 그 대화는 모델을 한 번
 * (최대 6초, `SRCH-BOT-017`) 기다려 받은 것이라 다시 물으면 같은 대기를 또 치른다.
 *
 * sessionStorage인 이유는 판매 초안(`sell/draftStorage`)과 같다 — 탭을 닫으면 끝나는 상태이고,
 * 같은 기기의 다른 사람이 새 탭에서 남의 대화를 보지 않게 한다. 키에 회원 id를 넣어 같은 탭에서
 * 계정을 바꿔도 앞 사람의 대화가 뜨지 않게 한다. 서버에는 아무것도 남기지 않는다(`SRCH-BOT-016`은
 * 서버 저장소 얘기이고 이 값은 그 탭의 브라우저 밖으로 나가지 않는다).
 *
 * 저장소가 막힌 환경에서는 조용히 메모리 동작으로 물러난다.
 */
export type StoredChat = {
  turns: Turn[]
  filters: SearchFilters
  /**
   * 마지막으로 모델에 보낸 문장. `?q=`로 같은 문장을 들고 다시 들어오면 이미 답한 것이므로
   * 다시 부르지 않는다.
   */
  lastAsked: string | null
  /**
   * `?q=`를 소비한 히스토리 항목(`location.key`). 뒤로 가기·새로고침은 같은 항목으로 돌아오므로
   * 이 값이 같으면 그 `?q=`는 이미 처리한 것이다.
   */
  entryKey: string | null
}

export const chatStorageKey = (userId: number) => `ketit:search-chat:${userId}`

/** 저장할 턴 수. 한 턴에 카드가 최대 20장(`PAGE`)이라 턴이 곧 크기다. */
export const MAX_STORED_TURNS = 30
/** 직렬화한 문자열 길이 상한. 탭 저장소는 출처당 5MB 안팎이고 다른 화면도 같이 쓴다. */
export const MAX_STORED_CHARS = 300_000

/**
 * 오래된 쪽부터 버려 상한 안에 맞춘다. 사용자 말과 그 답이 갈라지지 않게 사용자 턴에서 끊는다 —
 * 답만 남으면 무엇에 대한 답인지 모른다.
 */
function fit(value: StoredChat): string | null {
  let turns = value.turns.slice(-MAX_STORED_TURNS)
  for (;;) {
    const firstUser = turns.findIndex((turn) => turn.role === 'user')
    if (firstUser > 0) turns = turns.slice(firstUser)
    const text = JSON.stringify({ ...value, turns })
    if (text.length <= MAX_STORED_CHARS) return text
    const next = turns.findIndex((turn, index) => index > 0 && turn.role === 'user')
    if (next === -1) return null
    turns = turns.slice(next)
  }
}

export function saveChat(key: string, value: StoredChat) {
  try {
    const text = fit(value)
    if (text === null) sessionStorage.removeItem(key)
    else sessionStorage.setItem(key, text)
  } catch { /* 저장소를 못 쓰면 메모리 대화만 남는다 */ }
}

export function clearChat(key: string) {
  try { sessionStorage.removeItem(key) } catch { /* 위와 같다 */ }
}

const isTurn = (turn: unknown): turn is Turn => {
  if (!turn || typeof turn !== 'object') return false
  const value = turn as Record<string, unknown>
  if (value.role === 'user') return typeof value.text === 'string'
  return value.role === 'bot' && typeof value.total === 'number' && typeof value.message === 'string'
    && Array.isArray(value.items) && Array.isArray(value.chips) && Array.isArray(value.refinements)
    && typeof value.fallback === 'boolean'
}

/**
 * 저장된 대화를 읽는다. 모양이 어긋난 값(옛 배포, 손으로 고친 값)은 통째로 버린다 — 턴 하나가
 * 틀리면 그 뒤 칩·조건이 어디까지 맞는지 알 수 없다. 끝에 답이 없는 사용자 턴은 뗀다 — 요청이
 * 끝나기 전에 떠났거나 실패한 것이고, 되살리면 대답 없는 말풍선만 남는다.
 */
export function loadChat(key: string): StoredChat | null {
  let parsed: unknown
  try { parsed = JSON.parse(sessionStorage.getItem(key) ?? 'null') } catch { return null }
  if (!parsed || typeof parsed !== 'object') return null
  const stored = parsed as Partial<Record<keyof StoredChat, unknown>>
  if (!Array.isArray(stored.turns) || !stored.turns.every(isTurn)) return null
  if (!stored.filters || typeof stored.filters !== 'object' || Array.isArray(stored.filters)) return null
  const turns = [...stored.turns]
  while (turns.length > 0 && turns[turns.length - 1].role === 'user') turns.pop()
  return {
    turns,
    filters: stored.filters as SearchFilters,
    lastAsked: typeof stored.lastAsked === 'string' ? stored.lastAsked : null,
    entryKey: typeof stored.entryKey === 'string' ? stored.entryKey : null,
  }
}
