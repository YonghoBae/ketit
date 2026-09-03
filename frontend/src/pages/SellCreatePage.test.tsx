import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api'
import App from '../App'
import { StoreProvider } from '../data/store'
import { previewListingWorkspace } from '../features/sell/previewListingWorkspace'
import { listingWorkspace } from '../features/sell/workspace'

vi.mock('../features/sell/workspace', async () => {
  const { previewListingWorkspace: demo } = await import('../features/sell/previewListingWorkspace')
  return { listingWorkspace: { ...demo, create: vi.fn(), update: vi.fn(), eligibility: vi.fn(demo.eligibility) } }
})
function renderSell(path = '/sell') {
  return render(<StoreProvider><MemoryRouter initialEntries={[path]}><App /></MemoryRouter></StoreProvider>)
}
async function fill() {
  await screen.findByLabelText('공연 검색')
  fireEvent.click(screen.getByRole('button', { name: '공연 찾기' }))
  await screen.findByRole('option', { name: /KETIT 미리보기 공연/ })
  fireEvent.change(screen.getByLabelText('공연', { exact: true }), { target: { value: '101' } })
  await screen.findByRole('option', { name: /VIP · 정가/ })
  const sessions = await previewListingWorkspace.sessions(101)
  const session = new Date(Date.parse(sessions.items[0].startsAt) + 9 * 3600000).toISOString().slice(0, 16)
  fireEvent.change(screen.getByLabelText('공연 회차 일시'), { target: { value: session } })
  fireEvent.change(screen.getByLabelText('층'), { target: { value: '1' } })
  fireEvent.change(screen.getByLabelText('열'), { target: { value: '12' } })
  fireEvent.change(screen.getByLabelText('좌석 번호'), { target: { value: '5' } })
  fireEvent.change(screen.getByLabelText('1매당 판매가'), { target: { value: '100000' } })
  fireEvent.click(screen.getByLabelText('모바일 PIN'))
}
beforeEach(() => { vi.clearAllMocks(); vi.mocked(listingWorkspace.eligibility).mockImplementation(previewListingWorkspace.eligibility) })
describe('listing registration and editing', () => {
  it('submits a valid normal listing once and prevents duplicate pending submission', async () => {
    let resolve!: (item: Awaited<ReturnType<typeof listingWorkspace.create>>) => void
    vi.mocked(listingWorkspace.create).mockReturnValue(new Promise((done) => { resolve = done }))
    renderSell(); await fill()
    const button = screen.getByRole('button', { name: '매물 등록하기' })
    fireEvent.click(button); fireEvent.click(button)
    expect(listingWorkspace.create).toHaveBeenCalledTimes(1)
    expect(listingWorkspace.create).toHaveBeenCalledWith('mock-token', expect.objectContaining({ price: 100000, seatNumbers: [5], type: 'NORMAL' }))
    expect(screen.getByRole('button', { name: '저장 중…' })).toBeDisabled()
    resolve(await previewListingWorkspace.get(7101))
    await screen.findByRole('heading', { name: '내 매물 관리' })
  })
  it('rejects malformed seat input without modifying it', async () => {
    renderSell(); await fill()
    fireEvent.change(screen.getByLabelText('좌석 번호'), { target: { value: '5a' } })
    fireEvent.click(screen.getByRole('button', { name: '매물 등록하기' }))
    expect(listingWorkspace.create).not.toHaveBeenCalled()
    expect(screen.getByLabelText('좌석 번호')).toHaveValue('5a')
    expect(screen.getByRole('alert')).toHaveTextContent('양의 정수')
  })
  it('blocks registration when account, card or seller status is not eligible', async () => {
    vi.mocked(listingWorkspace.eligibility).mockResolvedValue({ userId: 1, verifiedAccount: false, activeCard: false, sellerStatus: 'TEMPORARILY_SUSPENDED' })
    renderSell()
    expect(await screen.findByRole('alert')).toHaveTextContent('정산 계좌 인증')
    expect(screen.getByRole('link', { name: '정산 계좌 연결' })).toHaveAttribute('href', '/my/payments')
    expect(screen.getByRole('alert')).toHaveTextContent('판매가 제한')
    expect(screen.getByRole('button', { name: '매물 등록하기' })).toBeDisabled()
    expect(listingWorkspace.create).not.toHaveBeenCalled()
  })
  it('preserves inputs on server errors and provides conflict reload instead of automatic retry', async () => {
    vi.mocked(listingWorkspace.update).mockRejectedValue(new ApiError(409, 'VERSION_CONFLICT', '충돌'))
    renderSell('/sell/7101/edit')
    await screen.findByRole('option', { name: /VIP · 정가/ })
    fireEvent.change(screen.getByLabelText('설명 (선택)'), { target: { value: '변경 설명' } })
    fireEvent.click(screen.getByRole('button', { name: '변경 내용 저장' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('다른 곳에서')
    expect(screen.getByLabelText('설명 (선택)')).toHaveValue('변경 설명')
    expect(listingWorkspace.update).toHaveBeenCalledWith('mock-token', 7101, { version: 0, description: '변경 설명' })
    expect(listingWorkspace.update).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: /최신 상태 다시/ })).toBeInTheDocument()
  })
  it('locks trading fields for sold listings and dutch pricing for existing auctions', async () => {
    const view = renderSell('/sell/7103/edit')
    await screen.findByRole('option', { name: /VIP · 정가/ })
    expect(screen.getByLabelText('1매당 판매가')).toBeDisabled()
    expect(screen.getByLabelText('설명 (선택)')).not.toBeDisabled()
    view.unmount()
    renderSell('/sell/7102/edit')
    await screen.findByRole('option', { name: /VIP · 정가/ })
    expect(screen.getByLabelText('1매당 시작가')).toBeDisabled()
    expect(screen.getByLabelText('판매 방식')).toBeDisabled()
  })
  it('refuses another sellers direct edit route', async () => {
    vi.mocked(listingWorkspace.eligibility).mockResolvedValue({ userId: 999, verifiedAccount: true, activeCard: true, sellerStatus: 'ACTIVE' })
    renderSell('/sell/7101/edit')
    expect(await screen.findByRole('alert')).toHaveTextContent('권한')
    expect(screen.queryByRole('button', { name: '변경 내용 저장' })).not.toBeInTheDocument()
  })
  it('navigates to management with keyboard', async () => {
    const user = userEvent.setup()
    renderSell(); await waitFor(() => expect(screen.getByLabelText('공연 검색')).toBeEnabled())
    screen.getAllByRole('link', { name: '내 매물 관리' }).at(-1)!.focus()
    await user.keyboard('{Enter}')
    await screen.findByRole('heading', { name: '내 매물 관리' })
  })
})
