import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import PerformanceSyncRunsPage from './PerformanceSyncRunsPage'

afterEach(() => vi.unstubAllGlobals())
const base = { startedAt: '2026-08-24T04:00:00+09:00', finishedAt: null, attemptedCount: 1, createdCount: 1, updatedCount: 0, skippedCount: 0, budgetExhausted: true, failures: [], abortedReason: null }
describe('PerformanceSyncRunsPage', () => {
  it('조회 오류를 빈 이력으로 오인하지 않도록 표시한다', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 403 })))
    render(<PerformanceSyncRunsPage />)
    await screen.findByRole('alert')
    expect(screen.queryByText('아직 공연 적재 실행 이력이 없습니다.')).not.toBeInTheDocument()
  })
  it('실행 상태와 처리 건수, 분류된 실패 사유를 표시한다', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ items: [{ ...base, id: 12, finishedAt: '2026-08-24T04:18:37+09:00', attemptedCount: 3, updatedCount: 1, skippedCount: 1, budgetExhausted: false, failures: [{ kopisId: 'PF251099', reason: 'REQUIRED_FIELD_MISSING' }] }], nextCursor: null, hasNext: false }))))
    render(<PerformanceSyncRunsPage />)
    const card = (await screen.findByText('적재 실행 #12')).closest('li') as HTMLElement
    expect(within(card).getByText('적재 실행 #12')).toBeInTheDocument(); expect(within(card).getByText('완료')).toBeInTheDocument(); expect(within(card).getByText('실패 항목 1건')).toBeInTheDocument(); expect(within(card).getByText('필수 정보 누락')).toBeInTheDocument()
  })
  it('끝난 시각이 있어도 중단된 실행은 완료가 아니라 중단과 그 사유로 보인다', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ items: [{ ...base, id: 22, finishedAt: '2026-09-27T04:00:01+09:00', attemptedCount: 0, createdCount: 0, budgetExhausted: false, abortedReason: 'IllegalStateException: KOPIS 목록 조회가 연속 3회 실패해 실행을 중단했습니다.' }], nextCursor: null, hasNext: false }))))
    render(<PerformanceSyncRunsPage />)
    const card = (await screen.findByText('적재 실행 #22')).closest('li') as HTMLElement
    expect(within(card).getByText('중단')).toBeInTheDocument()
    expect(within(card).queryByText('완료')).not.toBeInTheDocument()
    expect(within(card).getByText(/KOPIS 목록 조회가 연속 3회 실패/)).toBeInTheDocument()
  })
  it('다음 커서를 사용해 이력을 추가한다', async () => {
    const urls: string[] = []; vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => { const url = String(input); urls.push(url); return new Response(JSON.stringify(url.includes('cursor=next') ? { items: [{ ...base, id: 11 }], nextCursor: null, hasNext: false } : { items: [{ ...base, id: 12 }], nextCursor: 'next', hasNext: true })) }))
    const user = userEvent.setup(); render(<PerformanceSyncRunsPage />); await screen.findByText('적재 실행 #12'); expect(screen.getByText('호출 한도 소진')).toBeInTheDocument(); await user.click(screen.getByRole('button', { name: '이력 더 보기' })); await waitFor(() => expect(urls.some((url) => url.includes('cursor=next'))).toBe(true)); expect(screen.getByText('적재 실행 #11')).toBeInTheDocument()
  })
})
