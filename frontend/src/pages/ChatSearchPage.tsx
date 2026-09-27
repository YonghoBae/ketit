import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useSearchParams } from 'react-router'
import useTypingFocus from '../AppShell/useTypingFocus'
import type { SearchChip, SearchFilters, SearchRefinement } from '../api/catalog'
import { useAuth } from '../auth/AuthProvider'
import { searchCopy } from '../data/mockData'
import Bubble from '../features/chat/Bubble'
import ChatComposer from '../features/chat/ChatComposer'
import { ErrorState } from '../features/common/AsyncState'
import Button from '../features/common/Button'
import Carousel from '../features/common/Carousel'
import Modal from '../features/common/Modal'
import { ListingCardSkeleton, Skeleton } from '../features/common/Skeleton'
import ApiListingCard from '../features/market/ApiListingCard'
import { EmptyNote } from '../features/my/ui'
import { agentLink, apply, ask, refine, remove, type Turn } from '../features/search/chat'
import { chatStorageKey, clearChat, loadChat, saveChat } from '../features/search/chatStorage'

const SAMPLES = ['이번 주말 콘서트 2장', '10만원 이하 뮤지컬', '다음 주 저녁 공연']

/** 시작 화면과 `못 알아들었어요` 뒤에 같은 것을 낸다 — 둘 다 "이렇게 말하면 된다"가 답이다. */
function Samples({ onPick, disabled }: { onPick: (sample: string) => void; disabled?: boolean }) {
  return (
    <div className="flex flex-wrap gap-2">
      {SAMPLES.map((sample) => (
        <button key={sample} type="button" disabled={disabled} onClick={() => onPick(sample)}
          className="min-h-[44px] rounded-pill border border-line bg-surface px-3.5 text-xs font-bold text-ink-secondary transition-colors duration-200 ease-out hover:bg-soft active:scale-[0.98] disabled:opacity-50">
          {sample}
        </button>
      ))}
    </div>
  )
}

/**
 * 0건 답의 다음 행동. **공연이 정해졌을 때만 `이 조건으로`라고 말한다** — 자동구매는 공연이
 * 필수라, 공연 없이 넘기면 폼에서 공연부터 골라야 하고 그때 넘어간 것은 조건의 일부뿐이다.
 */
function AgentLink({ to, specified }: { to: string; specified: boolean }) {
  return (
    <Link to={to} className="flex min-h-12 items-center justify-center rounded-pill bg-ink px-4 text-sm font-bold text-surface">
      {specified ? '이 조건으로 자동구매 걸기' : '자동구매 등록하기'}
    </Link>
  )
}

export default function ChatSearchPage() {
  const { token, user, loading: authLoading } = useAuth()
  const location = useLocation()
  const [params] = useSearchParams()
  const [turns, setTurns] = useState<Turn[]>([])
  const [filters, setFilters] = useState<SearchFilters>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<Error | null>(null)
  /** 실패한 호출을 그대로 다시 부르는 함수. 오류 카드의 '다시 시도'가 쓴다. */
  const [retry, setRetry] = useState<(() => void) | null>(null)
  const latest = useRef<HTMLLIElement>(null)
  const started = useRef(false)
  const composer = useRef<HTMLInputElement>(null)
  const [confirmReset, setConfirmReset] = useState(false)
  /**
   * 대화의 세대. `새 대화`가 올린다. 요청은 시작할 때의 세대를 들고 있다가 답이 왔을 때 세대가
   * 바뀌었으면 버린다 — 모델은 최대 6초(`SRCH-BOT-017`) 걸리므로 그 사이 비운 대화에 앞 질문의
   * 답이 뒤늦게 들어와 되살아난다.
   */
  const generation = useRef(0)
  // 하단 탭이 입력 중에 숨는 것과 같은 판정이어야 입력줄이 탭과 어긋나지 않는다.
  const typing = useTypingFocus()
  // 저장하는 대화의 나머지 두 값. 화면에 그리지 않으므로 state가 아니다(`chatStorage`).
  const lastAsked = useRef<string | null>(null)
  const entryKey = useRef<string | null>(null)
  // 회원 id를 모르면(프로필 조회 실패) 저장하지 않는다 — 누구의 대화인지 모르는 키를 만들지 않는다.
  const storageKey = user ? chatStorageKey(user.id) : null

  // 복원보다 **먼저** 선언한다. 같은 커밋에서 복원 효과보다 늦게 돌면 아직 빈 `turns`로 저장본을
  // 덮는다. 요청 중에는 저장하지 않는다 — 답이 없는 사용자 턴은 되살릴 것이 아니다.
  useEffect(() => {
    if (!storageKey || !started.current || busy) return
    // 남길 것이 하나도 없으면(`새 대화` 직후) 키째 지운다.
    if (turns.length === 0 && lastAsked.current === null && entryKey.current === null) clearChat(storageKey)
    else saveChat(storageKey, { turns, filters, lastAsked: lastAsked.current, entryKey: entryKey.current })
  }, [storageKey, turns, filters, busy])

  // 새 답의 **시작**으로 내린다. 끝으로 내리면 "몇 건 찾았어요"를 지나쳐 카드만 보인다.
  useEffect(() => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    latest.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
  }, [turns])

  type Work = () => Promise<{ turn: Turn; filters?: SearchFilters } | Turn>

  /**
   * 호출과 조건 반영.
   *
   * <p><b>조건은 성공했을 때만 반영한다.</b> 칩을 누르자마자 `setFilters`를 하면 호출이
   * 실패해도 그 조건이 남아, 화면의 칩(마지막으로 성공한 턴)과 실제 검색 조건이 갈라진다.
   * 이어서 다른 칩을 누르면 실패한 조건까지 얹혀 나간다.
   */
  const execute = async (work: Work, intended?: SearchFilters) => {
    const mine = generation.current
    setBusy(true); setError(null)
    try {
      const result = await work()
      if (mine !== generation.current) return
      const turn = 'turn' in result ? result.turn : result
      // 서버가 확정한 조건이 있으면 그것을, 없으면 이번 시도가 의도한 조건을 반영한다.
      const settled = 'turn' in result ? result.filters : undefined
      if (settled) setFilters(settled)
      else if (intended) setFilters(intended)
      setTurns((current) => [...current, turn])
      setRetry(null)
    } catch (cause) {
      if (mine !== generation.current) return
      setError(cause instanceof Error ? cause : new Error('검색하지 못했어요.'))
      // 재시도는 사용자 발화를 다시 쌓지 않는다 — 같은 말을 두 번 한 것처럼 보인다.
      setRetry(() => () => void execute(work, intended))
    } finally {
      if (mine === generation.current) setBusy(false)
    }
  }

  const run = async (label: string, work: Work, intended?: SearchFilters) => {
    if (busy || !token) return
    setTurns((current) => [...current, { role: 'user', text: label }])
    await execute(work, intended)
  }

  const askAndRemember = async (query: string) => {
    const mine = generation.current
    const result = await ask(token!, query)
    if (mine === generation.current) lastAsked.current = query
    return result
  }

  const send = (text: string) => {
    const query = text.trim()
    if (!query || query.length > 200) return
    void run(query, () => askAndRemember(query))
  }

  const pick = (refinement: SearchRefinement) => {
    const next = apply(filters, refinement)
    void run(refinement.label, () => refine(next), next)
  }

  const drop = (chip: SearchChip) => {
    const next = remove(filters, chip)
    void run(`${chip.label} 빼기`, () => refine(next), next)
  }

  /**
   * `새 대화` — 턴·조건·마지막으로 물은 문장을 비우고 진행 중인 요청을 무효로 한다.
   *
   * <p>`?q=`를 소비한 표식(`entryKey`)은 **지금 이 히스토리 항목의 것일 때만** 남긴다. 지우면
   * 새로고침이 같은 `?q=`를 새 질문으로 읽어 방금 비운 질문을 다시 보낸다. 다른 항목의 표식은
   * 이제 막을 것이 없어 버린다 — 그러면 저장할 것이 없어 저장소 키도 사라진다.
   */
  const reset = () => {
    generation.current += 1
    setTurns([]); setFilters({}); setBusy(false); setError(null); setRetry(null)
    lastAsked.current = null
    if (entryKey.current !== location.key) entryKey.current = null
    setConfirmReset(false)
  }

  /**
   * 들어올 때 한 번 — 이 탭에 남은 대화를 되살리고, `?q=`가 새로 온 것이면 그 문장을 묻는다.
   *
   * <p>`?q=`는 검색 화면이 적어 둔 검색어를 들고 넘어오는 경로다(`ApiSearchPage`의 챗봇 링크).
   * 예전에는 마운트마다 대화가 비어 있어서 그 문장이 곧 새 대화의 첫 질문이었다. 대화가 남는 지금도
   * **새 질문**이라는 뜻은 같지만 앞 대화를 지우지는 않고 이어 붙인다 — 문장 질문은 앞 조건을
   * 물려받지 않으므로(`SRCH-BOT-011`) 이어 붙여도 새로 시작한 것과 같은 검색이고, 지우면 방금
   * 보던 답을 다시 볼 길이 없어진다.
   *
   * <p>다시 묻지 않는 경우는 둘이다. 같은 히스토리 항목으로 돌아온 것(상세에서 뒤로·새로고침 —
   * `location.key`가 같다)과, 그 문장이 마지막으로 모델에 보낸 문장인 것. 둘 다 이미 답이 화면에
   * 있는데 최대 6초(`SRCH-BOT-017`)를 또 기다리게 하던 경로다.
   */
  useEffect(() => {
    if (authLoading || !token || started.current) return
    started.current = true
    const saved = storageKey ? loadChat(storageKey) : null
    if (saved) {
      setTurns(saved.turns); setFilters(saved.filters)
      lastAsked.current = saved.lastAsked; entryKey.current = saved.entryKey
    }
    const q = params.get('q')?.trim()
    if (!q || q.length > 200 || entryKey.current === location.key) return
    entryKey.current = location.key
    if (saved && saved.turns.length > 0 && q === saved.lastAsked) return
    void run(q, () => askAndRemember(q))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, token, storageKey])

  if (authLoading) return <EmptyNote>로그인 정보를 확인하는 중이에요</EmptyNote>
  if (!token) {
    return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />
  }

  return (
    // 대화는 좁은 한 줄로 읽는다. 1200px 본문 폭 그대로 두면 봇의 말이 화면을 가로지르는
    // 한 줄이 되어 대화로 읽히지 않는다.
    <div className="flex w-full flex-col gap-3">
      <h1 className="sr-only">티켓 챗봇</h1>

      {/* 백바 액션은 라우트 표의 고정 링크라 "대화가 있을 때만"을 말할 수 없어 대화 위에 둔다.
          빈 대화에는 지울 것이 없으므로 그리지 않는다. */}
      {turns.length > 0 && (
        <div className="flex justify-end">
          <button type="button" onClick={() => setConfirmReset(true)}
            className="flex min-h-11 items-center rounded-pill px-3 text-xs font-extrabold text-brand-green transition-colors duration-200 ease-out hover:bg-soft active:bg-soft">
            새 대화
          </button>
        </div>
      )}

      {turns.length === 0 && !busy && (
        <div className="flex flex-col gap-2">
          <Bubble from="peer">
            어떤 공연을 찾으세요? 문장으로 말해주시면 조건으로 바꿔서 찾아드릴게요.
          </Bubble>
          <Samples onPick={send} />
        </div>
      )}

      <ol className="flex flex-col gap-3">
        {turns.map((turn, index) => (
          <li key={index} ref={index === turns.length - 1 ? latest : undefined} className="flex flex-col gap-2">
            {turn.role === 'user' ? (
              <Bubble from="me">{turn.text}</Bubble>
            ) : (
              <div className="flex flex-col gap-2">
                {/* 답 하나를 박스 하나로 묶는다. 봇이 하는 말과 그 결과가 같은 경계 안에
                    있어야 어디까지가 한 답인지 읽힌다. 조건을 바꾸는 것들은 답이 아니라
                    다음 행동이므로 이 박스 밖에 둔다. */}
                <section className="overflow-hidden rounded-lg border border-line bg-surface shadow-sm">
                  <p className="p-4 text-sm leading-relaxed text-ink">{turn.message}</p>

                  {turn.items.length > 0 && (
                    <div className="border-t border-line-subtle">
                      <Carousel label={`${turn.total}건 중 ${turn.items.length}건`}>
                        {turn.items.map((item) => (
                          <li key={item.listingId} className="w-[90%] shrink-0 sm:w-[58%]">
                            <ApiListingCard item={item} compact notchClass="bg-surface" state={{ returnTo: '/search/chat' }} />
                          </li>
                        ))}
                      </Carousel>
                    </div>
                  )}
                </section>

                {/* 지금 걸린 조건과 더 걸 수 있는 조건은 같은 일을 한다 — 검색을 바꾸는 것이다.
                    그래서 한 묶음으로 둔다. 초록 채움은 지금 걸린 것(눌러서 빼기),
                    테두리만 있는 것은 더 걸 수 있는 것(눌러서 넣기). */}
                {(turn.chips.length > 0 || turn.refinements.length > 0) && (
                  <div className="flex flex-col gap-2 pt-1">
                    <p className="px-1 text-xs font-bold text-ink-secondary">이렇게 검색해볼까요?</p>
                    <div className="flex flex-wrap gap-2">
                      {turn.chips.map((chip, chipIndex) => (
                        <button key={`on-${chip.filter}-${chipIndex}`} type="button" disabled={busy}
                          onClick={() => drop(chip)} aria-label={`${chip.label} 조건 빼기`}
                          className="flex min-h-[44px] items-center gap-1.5 rounded-pill border border-green-line bg-green-soft px-3.5 text-xs font-bold text-brand-green transition-colors duration-200 ease-out hover:bg-surface active:scale-[0.98] disabled:opacity-50">
                          {chip.label}<span aria-hidden="true">×</span>
                        </button>
                      ))}
                      {turn.refinements.map((refinement) => (
                        <button key={`add-${refinement.filter}-${refinement.label}`} type="button" disabled={busy}
                          onClick={() => pick(refinement)} aria-label={`${refinement.label} 조건 넣기`}
                          className="flex min-h-[44px] items-center gap-1.5 rounded-pill border border-line bg-surface px-3.5 text-xs font-bold text-ink transition-colors duration-200 ease-out hover:bg-soft active:scale-[0.98] disabled:opacity-50">
                          <span aria-hidden="true">+</span>{refinement.label}
                          <span className="font-semibold text-ink-secondary">{refinement.count.toLocaleString('ko-KR')}건</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* 0건의 다음 행동은 0건의 뜻에 따라 다르다. 조건이 있는데 매물이 없으면
                    "생기면 사겠다"(자동구매)가 답이지만, 조건을 아예 만들지 못했으면
                    걸 조건이 없다 — 그 화면에 `이 조건으로`라고 쓰면 있지도 않은 조건을
                    가리키는 말이 된다. 그때는 다시 말할 길을 준다. */}
                {turn.total === 0 && (turn.fallback ? (
                  <div className="flex flex-col gap-2 pt-1">
                    <p className="px-1 text-xs font-bold text-ink-secondary">이렇게 말해보세요</p>
                    <Samples onPick={send} disabled={busy} />
                  </div>
                ) : (
                  <AgentLink {...agentLink(turn.filters ?? filters, turn.performanceId)} />
                ))}
              </div>
            )}
          </li>
        ))}
        {/* 모델을 최대 6초 기다린다(SRCH-BOT-017). 그동안 답이 어떤 모양으로 올지 미리
            자리를 잡아 둔다 — 글자 한 줄만 두면 화면이 멈춘 것처럼 보인다. */}
        {busy && (
          <li className="flex flex-col gap-2">
            <Bubble from="peer"><span role="status">찾고 있어요…</span></Bubble>
            <section className="overflow-hidden rounded-lg border border-line bg-surface shadow-sm">
              <div className="flex flex-col gap-2 p-4">
                <Skeleton className="h-4 w-3/5" />
                <Skeleton className="h-4 w-2/5" />
              </div>
              <div className="border-t border-line-subtle px-3 py-3">
                <ListingCardSkeleton />
              </div>
            </section>
          </li>
        )}
      </ol>

      {error && <ErrorState error={error} title="검색하지 못했어요." action={retry && <Button onClick={retry}>다시 시도</Button>} />}

      {/* 하단 탭이 있는 화면이라 그 높이(72px)만큼 올린다. 겹치면 입력창이 가려진다.
          입력 중에는 탭이 물러나므로(`useTypingFocus`) 화면 바닥까지 내린다 — 72px를 그대로
          두면 키보드와 입력줄 사이에 빈 띠가 남는다. safe area는 입력줄의 하단 여백이 맡는다. */}
      <ChatComposer inputRef={composer} label="메시지" placeholder={searchCopy.placeholder} onSend={send} className={typing ? 'md:bottom-auto!' : 'bottom-[72px]! md:bottom-auto!'} />

      <Modal open={confirmReset} onClose={() => setConfirmReset(false)} title="지금 대화를 지우고 새로 시작할까요?" placement="bottom" returnFocus={composer}>
        <p className="text-sm leading-6 text-ink-secondary">이 탭에 남은 질문과 답, 걸어 둔 조건이 지워져요.</p>
        <div className="mt-4 flex gap-2">
          <Button variant="secondary" onClick={() => setConfirmReset(false)}>취소</Button>
          <Button onClick={reset}>새로 시작</Button>
        </div>
      </Modal>
    </div>
  )
}
