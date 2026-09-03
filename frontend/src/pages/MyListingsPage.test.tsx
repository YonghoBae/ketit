import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, type OwnedListing, type OwnedListingPage } from '../api'
import MyListingsPage from './MyListingsPage'
import { listingWorkspace } from '../features/sell/workspace'
vi.mock('../features/sell/workspace', () => ({ listingWorkspace: { mine: vi.fn(), hide: vi.fn(), remove: vi.fn(), reactivate: vi.fn() } }))
const row: OwnedListing = { listingId: 71, performanceId: 101, performanceTitle: '테스트 공연', sessionStartsAt: '2099-09-20T19:00:00+09:00', type: 'NORMAL', quantity: 2, seatType: 'RESERVED', seatGrade: 'VIP', faceValue: 132000, currentUnitPrice: 100000, delivery: ['PIN'], status: 'AVAILABLE', deletedAt: null, reservedBuyerId: null, reservedUntil: null, version: 9, createdAt: '2026-09-02T12:00:00+09:00' }
const page = (items = [row], nextCursor: string | null = null): OwnedListingPage => ({ items, nextCursor, pricedAt: '2026-09-02T12:00:00+09:00' })
function open(path = '/my/listings') { return render(<MemoryRouter initialEntries={[path]}><MyListingsPage /></MemoryRouter>) }
beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(listingWorkspace.mine).mockResolvedValue(page())
  for (const method of ['showModal', 'close']) Object.defineProperty(HTMLDialogElement.prototype, method, { configurable: true, value: function(this: HTMLDialogElement) { if (method === 'showModal') this.setAttribute('open', ''); else this.removeAttribute('open') } })
})
describe('my listing management', () => {
  it('requires confirmation for hide, sends the current version and reloads server state', async () => {
    open(); await screen.findByText('테스트 공연')
    fireEvent.click(screen.getByRole('button', { name: '숨기기' }))
    expect(listingWorkspace.hide).not.toHaveBeenCalled()
    vi.mocked(listingWorkspace.mine).mockResolvedValue(page([{ ...row, deletedAt: '2026-09-02T12:00:00+09:00', version: 10 }]))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '확인' }))
    await waitFor(() => expect(listingWorkspace.hide).toHaveBeenCalledWith('mock-token', 71, 9))
    await screen.findByText('숨김')
    expect(screen.queryByRole('link', { name: '수정' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '다시 판매하기' })).toBeEnabled()
  })
  it('removes only after explicit permanent delete confirmation', async () => {
    open(); await screen.findByText('테스트 공연')
    fireEvent.click(screen.getByRole('button', { name: '영구 삭제' }))
    expect(screen.getByRole('dialog')).toHaveTextContent('복구할 수 없으며')
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '취소' }))
    expect(listingWorkspace.remove).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: '영구 삭제' }))
    vi.mocked(listingWorkspace.mine).mockResolvedValue(page([]))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '확인' }))
    await waitFor(() => expect(listingWorkspace.remove).toHaveBeenCalledWith('mock-token', 71, 9))
    await screen.findByText('이 조건에 맞는 매물이 없습니다.')
  })
  it('does not retry an outdated version and retains state on conflict', async () => {
    vi.mocked(listingWorkspace.hide).mockRejectedValue(new ApiError(409, 'VERSION_CONFLICT', '충돌'))
    open(); await screen.findByText('테스트 공연')
    fireEvent.click(screen.getByRole('button', { name: '숨기기' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '확인' }))
    await screen.findByRole('alert')
    expect(within(screen.getByRole('dialog')).getByRole('button', { name: '확인' })).toBeDisabled()
    expect(listingWorkspace.hide).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: '최신 목록 다시 불러오기' }))
    await waitFor(() => expect(listingWorkspace.mine).toHaveBeenCalledTimes(2))
  })
  it('uses server filtering and cursor pagination with no fabricated count', async () => {
    vi.mocked(listingWorkspace.mine).mockResolvedValueOnce(page([row], 'cursor-2')).mockResolvedValueOnce(page([{ ...row, listingId: 72, performanceTitle: '다음 공연' }]))
    open('/my/listings?status=AVAILABLE&deleted=false')
    await screen.findByText('테스트 공연')
    fireEvent.click(screen.getByRole('button', { name: '매물 더 보기' }))
    await screen.findByText('다음 공연')
    expect(listingWorkspace.mine).toHaveBeenLastCalledWith('mock-token', { status: 'AVAILABLE', deleted: false, limit: 20, cursor: 'cursor-2' })
    expect(screen.getByText('테스트 공연')).toBeInTheDocument()
  })
  it('exposes description-only edits for sold listings and reactivation for suspended listings', async () => {
    vi.mocked(listingWorkspace.mine).mockResolvedValue(page([{ ...row, status: 'SOLD' }, { ...row, listingId: 72, status: 'SUSPENDED_BY_POLICY' }]))
    open(); await screen.findAllByText('테스트 공연')
    expect(screen.queryByRole('button', { name: '영구 삭제' })).not.toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: '설명 수정' })).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: '다시 판매하기' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '확인' }))
    await waitFor(() => expect(listingWorkspace.reactivate).toHaveBeenCalledWith('mock-token', 72, 9))
  })
})
