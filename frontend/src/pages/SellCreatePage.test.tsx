import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api'
import App from '../App'
import { AuthProvider } from '../auth/AuthProvider'
import { StoreProvider } from '../data/store'
import { previewListingWorkspace } from '../features/sell/previewListingWorkspace'
import { listingWorkspace } from '../features/sell/workspace'

vi.mock('../features/sell/workspace', async () => {
  const { previewListingWorkspace: demo } = await import('../features/sell/previewListingWorkspace')
  return { listingWorkspace: { ...demo, create: vi.fn(), update: vi.fn(), eligibility: vi.fn(demo.eligibility), ocrAutofill: vi.fn(demo.ocrAutofill) } }
})
function renderSell(path = '/sell') {
  return render(<AuthProvider><StoreProvider><MemoryRouter initialEntries={[path]}><App /></MemoryRouter></StoreProvider></AuthProvider>)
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
beforeEach(() => {
  vi.clearAllMocks(); vi.mocked(listingWorkspace.eligibility).mockImplementation(previewListingWorkspace.eligibility)
  vi.mocked(listingWorkspace.ocrAutofill).mockImplementation(previewListingWorkspace.ocrAutofill)
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:test'), revokeObjectURL: vi.fn() }))
})
afterEach(() => vi.unstubAllGlobals())
describe('listing registration and editing', () => {
  it('keeps partial OCR values when the seller searches for an unmatched performance', async () => {
    const result = await previewListingWorkspace.ocrAutofill('token', new File([], 'ticket.png'))
    vi.mocked(listingWorkspace.ocrAutofill).mockResolvedValue({ ...result, performanceId: null, performanceTitle: null, seatGrade: 'UNKNOWN' })
    renderSell()
    fireEvent.change(await screen.findByLabelText('티켓 이미지 선택'), { target: { files: [new File(['ticket'], 'ticket.png', { type: 'image/png' })] } })
    fireEvent.click(screen.getByRole('button', { name: '티켓 읽기' }))
    fireEvent.click(await screen.findByRole('button', { name: '확인한 정보 적용' }))
    const session = (screen.getByLabelText('공연 회차 일시') as HTMLInputElement).value
    fireEvent.click(screen.getByRole('button', { name: '공연 찾기' }))
    await screen.findByRole('option', { name: /KETIT 미리보기 공연/ })
    fireEvent.change(screen.getByLabelText('공연', { exact: true }), { target: { value: '101' } })
    await screen.findByRole('option', { name: /VIP · 정가/ })
    expect(screen.getByLabelText('공연 회차 일시')).toHaveValue(session)
    expect(screen.getByLabelText('좌석 번호')).toHaveValue('5')
    expect(screen.getByLabelText('좌석 등급')).toHaveValue('UNKNOWN')
    expect(screen.getByRole('option', { name: /공연 등급을 다시 선택/ })).toBeInTheDocument()
  })
  it('preserves OCR fields through catalog loading, allows edits and submits the same validated payload', async () => {
    vi.mocked(listingWorkspace.create).mockResolvedValue(await previewListingWorkspace.get(7101))
    renderSell()
    const input = await screen.findByLabelText('티켓 이미지 선택')
    fireEvent.change(screen.getByLabelText('매수'), { target: { value: '2' } })
    fireEvent.change(input, { target: { files: [new File(['ticket'], 'ticket.png', { type: 'image/png' })] } })
    fireEvent.click(screen.getByRole('button', { name: '티켓 읽기' }))
    fireEvent.click(await screen.findByRole('button', { name: '확인한 정보 적용' }))
    await screen.findByRole('option', { name: /VIP · 정가/ })
    expect(screen.getByLabelText('공연', { exact: true })).toHaveValue('101')
    expect(screen.getByLabelText('공연 회차 일시')).not.toHaveValue('')
    expect(screen.getByLabelText('좌석 번호')).toHaveValue('5')
    expect(screen.getByLabelText('매수')).toHaveValue(2)
    expect(screen.getByLabelText('1매당 판매가')).toHaveValue(null)
    fireEvent.change(screen.getByLabelText('좌석 등급'), { target: { value: 'R' } })
    fireEvent.change(screen.getByLabelText('좌석 번호'), { target: { value: '5, 6' } })
    fireEvent.change(screen.getByLabelText('1매당 판매가'), { target: { value: '90000' } })
    fireEvent.click(screen.getByLabelText('모바일 PIN'))
    fireEvent.click(screen.getByRole('button', { name: '매물 등록하기' }))
    await screen.findByRole('heading', { name: '내 매물 관리' })
    expect(listingWorkspace.create).toHaveBeenCalledWith('mock-token', expect.objectContaining({ quantity: 2, seatGrade: 'R', seatNumbers: [5, 6], price: 90000 }))
    expect(vi.mocked(listingWorkspace.create).mock.calls[0][1]).not.toHaveProperty('faceValue')
  })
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
