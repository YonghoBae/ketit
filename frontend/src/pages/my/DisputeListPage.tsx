import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router'
import type { MyDisputeItem } from '../../api'
import { useAuth } from '../../auth/AuthProvider'
import { ErrorState, LoadingState } from '../../features/common/AsyncState'
import Button from '../../features/common/Button'
import { disputeToken, loadMyDisputes } from '../../features/disputes/workspace'
import { cardClass } from '../../features/my/ui'
import { dayOnly, sessionShort } from '../../features/common/datetime'

const reasonLabels: Record<MyDisputeItem['reason'], string> = {
  TICKET_NOT_DELIVERED: '기한 내 티켓 미전달',
  TICKET_INFO_MISMATCH: '티켓 정보 불일치',
  FALSE_ADJACENCY: '허위 연석',
  UNUSABLE_OR_DUPLICATE_TICKET: '입장 불가·중복 티켓',
  FALSE_FACE_VALUE: '정가 허위',
  OTHER: '기타 분쟁 사유',
}

export default function DisputeListPage() {
  const { token: authToken } = useAuth()
  const location = useLocation()
  const token = disputeToken(authToken)
  const [items, setItems] = useState<MyDisputeItem[] | null>(null)
  const [error, setError] = useState<unknown>(null)
  // 최신 접수순 커서 페이지다(ESCROW-DISPUTE-008). 한 번에 전부 받지 않는다.
  const [cursor, setCursor] = useState<string | null>(null)
  const [loadingMore, setLoadingMore] = useState(false)
  const [moreError, setMoreError] = useState<unknown>(null)
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    if (!token) return
    let active = true
    loadMyDisputes(token)
      .then(page => { if (active) { setItems(page.items); setCursor(page.hasNext ? page.nextCursor : null) } })
      .catch(cause => { if (active) setError(cause) })
    return () => { active = false }
  }, [token, retry])
  // 첫 조회가 실패하면 화면에 아무것도 없다. 예전에는 재시도 버튼이 없어 새로고침밖에 길이 없었다.
  const reload = () => { setError(null); setItems(null); setCursor(null); setMoreError(null); setRetry(value => value + 1) }

  const loadMore = async () => {
    if (!token || !cursor || loadingMore) return
    setLoadingMore(true); setMoreError(null)
    try {
      const page = await loadMyDisputes(token, cursor)
      // 앞 페이지와 겹치는 항목은 버린다 — 서버가 커서를 지키면 없지만, 두 번 누른 경우를 막는다.
      setItems(current => [...(current ?? []), ...page.items.filter(item => !(current ?? []).some(old => old.id === item.id))])
      setCursor(page.hasNext ? page.nextCursor : null)
    } catch (cause) { setMoreError(cause) }
    finally { setLoadingMore(false) }
  }

  if (!token) return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />

  return <div className="grid gap-4">
    <h1 className="sr-only">분쟁 심사 내역</h1>
    <p className="text-sm leading-relaxed text-ink-secondary">채팅방에서 접수한 문제 신고와 처리 결과를 확인할 수 있어요.</p>
    {error ? <ErrorState error={error} title="분쟁 심사 내역을 불러오지 못했어요." action={<Button onClick={reload}>다시 시도</Button>} /> : items === null ? <LoadingState message="분쟁 심사 내역을 불러오는 중이에요." /> : items.length === 0 ? <section className="py-16 text-center"><strong className="block text-base text-ink">접수한 문제 신고가 없어요</strong><p className="mt-2 text-sm text-ink-secondary">거래 중 문제가 생기면 주문 채팅의 문제 신고를 이용해주세요.</p><Link to="/chat" className="mt-5 inline-flex min-h-[44px] items-center rounded-sm border border-line bg-surface px-5 text-sm font-bold text-ink">주문 채팅 보기</Link></section> : <ul className="grid gap-3">{items.map(item => <li key={item.id}><Link to={`/disputes/${item.id}`} className={`${cardClass} block`}><div className="flex items-start justify-between gap-3"><div className="min-w-0"><strong className="line-clamp-2 text-sm text-ink [overflow-wrap:anywhere]">{item.performanceTitle}</strong><span className="mt-1 block text-xs text-ink-secondary">{`${sessionShort(item.sessionStartsAt)} 공연`}</span><span className="mt-2 block text-sm font-semibold text-ink">{reasonLabels[item.reason]}</span><span className="mt-1 block text-xs text-ink-secondary">주문 {item.orderId} · {dayOnly(item.createdAt)}</span></div><span className={`shrink-0 rounded-pill px-3 py-1 text-xs font-bold ${item.status === 'OPEN' ? 'bg-orange-soft text-ink' : 'bg-green-soft text-brand-green'}`}>{item.status === 'OPEN' ? '심사 중' : '심사 완료'}</span></div><span className="mt-3 block text-right text-xs font-semibold text-ink-secondary">상세 보기 ›</span></Link></li>)}</ul>}
    {moreError ? <ErrorState error={moreError} title="다음 분쟁을 불러오지 못했어요." action={<Button onClick={() => void loadMore()}>다시 시도</Button>} /> : null}
    {cursor && <Button variant="secondary" busy={loadingMore} onClick={() => void loadMore()}>분쟁 더 보기</Button>}
  </div>
}
