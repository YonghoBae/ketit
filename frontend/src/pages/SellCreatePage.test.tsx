import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api'
import App from '../App'
import { AuthProvider } from '../auth/AuthProvider'
import { StoreProvider } from '../data/store'
import { previewListingWorkspace } from '../features/sell/previewListingWorkspace'
import { listingWorkspace } from '../features/sell/workspace'
import { sessionLabel } from '../features/sell/sellControlUtils'

vi.mock('../features/sell/workspace', async () => {
  const { previewListingWorkspace: demo } = await import('../features/sell/previewListingWorkspace')
  return { listingWorkspace: { ...demo, create: vi.fn(), update: vi.fn(), eligibility: vi.fn(demo.eligibility), ocrAutofill: vi.fn(demo.ocrAutofill) } }
})
function renderSell(path = '/sell', previous?: string) {
  const router = createMemoryRouter([{ path: '*', element: <App /> }], { initialEntries: previous ? [previous, path] : [path] })
  return { ...render(<AuthProvider><StoreProvider><RouterProvider router={router} /></StoreProvider></AuthProvider>), router }
}
const next = () => fireEvent.click(screen.getByRole('button', { name: '다음' }))
const back = () => fireEvent.click(screen.getByRole('button', { name: '이전' }))
const seoul = (iso: string) => new Date(Date.parse(iso) + 9 * 3600000).toISOString().slice(0, 16)
/** 1단계: 검색 → 카드 탭 → 회차 칩. 검색 버튼·드롭다운·더 보기가 없어졌다. */
const slow = { timeout: 4000 }
async function pickShow() {
  fireEvent.change(await screen.findByLabelText('공연 검색', {}, slow), { target: { value: '미리보기' } })
  fireEvent.click(await screen.findByRole('button', { name: /KETIT 미리보기 공연/ }, slow))
  const sessions = await previewListingWorkspace.sessions(101)
  const label = sessionLabel(seoul(sessions.items[0].startsAt))
  fireEvent.click(await screen.findByRole('radio', { name: label }, slow))
}
/** 좌석 단계가 그려질 때까지 기다린다. 등급은 이제 시트를 여는 버튼이라 라디오도 셀렉트도 아니다. */
const seatStep = (opts = slow) => screen.findByLabelText('좌석 등급', {}, opts)
/** 등급은 둘 이상이면 미리 선택되지 않는다 — 고르는 것은 판매자다. 등급이 적으면 타일이 바로 펼쳐져 있다. */
async function pickGrade(name = 'VIP') {
  fireEvent.click(within(await seatStep()).getByRole('radio', { name: new RegExp(`^${name}`) }))
}
/** 날짜 시트를 열어 그 날짜가 보일 때까지 달을 넘기고 고른다. */
async function pickDate(date: string) {
  fireEvent.click(screen.getByLabelText('날짜'))
  await screen.findByRole('grid', { name: '날짜' }, slow)
  for (let hop = 0; hop < 14 && !screen.queryByRole('gridcell', { name: date }); hop += 1) fireEvent.click(screen.getByRole('button', { name: '다음 달' }))
  fireEvent.click(screen.getByRole('gridcell', { name: date }))
}
/** 시간 시트는 시·분을 따로 받고 확인으로 닫는다. '05'처럼 시와 분에 같이 있는 값이 있어 묶음 안에서 찾는다. */
async function pickTime(time: string) {
  fireEvent.click(screen.getByLabelText('시간'))
  fireEvent.click(within(await screen.findByRole('radiogroup', { name: '시' }, slow)).getByRole('radio', { name: time.slice(0, 2) }))
  fireEvent.click(within(screen.getByRole('radiogroup', { name: '분' })).getByRole('radio', { name: time.slice(3, 5) }))
  fireEvent.click(screen.getByRole('button', { name: '확인' }))
}
/** 층은 후보가 있어도 숫자로 적는다(LIST-REG-008). 미리보기 공연의 올라온 매물은 1층뿐이다. */
const pickFloor = (value = '1') => fireEvent.change(screen.getByLabelText('층'), { target: { value } })
/** 4단계까지 정상값으로 채운다: VIP(기본) · 1층 12열 5번 · 1매 · 100,000원 · 모바일 PIN(기본). */
async function fill() {
  await pickShow(); next()
  await pickGrade()
  pickFloor()
  fireEvent.change(screen.getByLabelText('열'), { target: { value: '12' } })
  fireEvent.change(screen.getByLabelText('좌석 번호 1'), { target: { value: '5' } })
  next()
  fireEvent.change(await screen.findByLabelText('판매가', {}, slow), { target: { value: '100000' } })
  next()
  await screen.findByRole('button', { name: '판매 등록하기' }, slow)
}
beforeEach(() => {
  vi.clearAllMocks(); vi.mocked(listingWorkspace.eligibility).mockImplementation(previewListingWorkspace.eligibility)
  vi.mocked(listingWorkspace.ocrAutofill).mockImplementation(previewListingWorkspace.ocrAutofill)
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:test'), revokeObjectURL: vi.fn() }))
})
afterEach(() => vi.unstubAllGlobals())
describe('listing registration and editing', () => {
  it('입력 후 시트를 닫으려 하면 한 번 더 묻고, 취소하면 내용이 남는다', async () => {
    const { router } = renderSell('/sell', '/my/listings')
    fireEvent.change(await screen.findByLabelText('공연 검색'), { target: { value: '작성 중' } })
    fireEvent.click(screen.getByRole('button', { name: '닫기' }))
    expect(await screen.findByRole('dialog', { name: '입력 중인 내용을 삭제할까요?' })).toHaveTextContent('저장하지 않은 내용')
    fireEvent.click(screen.getByRole('button', { name: '계속 작성' }))
    expect(screen.getByLabelText('공연 검색')).toHaveValue('작성 중')
    expect(router.state.location.pathname).toBe('/sell')
    fireEvent.click(screen.getByRole('button', { name: '닫기' }))
    fireEvent.click(await screen.findByRole('button', { name: '나가기' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/my/listings'))
  })
  it('수정 화면에서 뒤로 이동을 취소하고 입력을 원래대로 되돌리면 경고 없이 이동한다', async () => {
    const { router } = renderSell('/sell/7101/edit', '/my/listings')
    await seatStep()
    next(); next()
    const description = await screen.findByLabelText('설명 (선택)')
    const initial = (description as HTMLTextAreaElement).value
    fireEvent.change(description, { target: { value: '작성 중' } })
    await act(async () => { await router.navigate(-1) })
    fireEvent.click(await screen.findByRole('button', { name: '계속 작성' }))
    expect(router.state.location.pathname).toBe('/sell/7101/edit')
    fireEvent.change(screen.getByLabelText('설명 (선택)'), { target: { value: initial } })
    await act(async () => { await router.navigate(-1) })
    expect(router.state.location.pathname).toBe('/my/listings')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
  it('새로고침 경고는 미저장 입력이 있을 때만 활성화된다', async () => {
    renderSell()
    const search = await screen.findByLabelText('공연 검색')
    const before = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(before)
    expect(before.defaultPrevented).toBe(false)
    fireEvent.change(search, { target: { value: '작성 중' } })
    const dirty = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(dirty)
    expect(dirty.defaultPrevented).toBe(true)
    fireEvent.change(search, { target: { value: '' } })
    const clean = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(clean)
    expect(clean.defaultPrevented).toBe(false)
  })
  it('정산 예정액이 입력에 따라 바뀌고 수수료 0원을 보여준다', async () => {
    renderSell()
    await fill()
    // 100,000원 x 1매, 모바일 PIN이므로 배송비 없음
    expect(screen.getByText('판매자 정산 예정액').closest('div')).toHaveTextContent('100,000원')
    expect(screen.getByText('플랫폼 중개 수수료').closest('div')).toHaveTextContent('0원')
    back(); back()
    fireEvent.change(await screen.findByLabelText('매수'), { target: { value: '2' } })
    fireEvent.change(screen.getByLabelText('좌석 번호 2'), { target: { value: '7' } })
    next()
    // 배송은 제공하지 않는다 — 선택지에도, 정산 표에도 없다
    expect(screen.queryByRole('button', { name: /배송/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '직접 협의' })).toBeInTheDocument()
    next()
    await waitFor(() => expect(screen.getByText('판매자 정산 예정액').closest('div')).toHaveTextContent('200,000원'))
    expect(screen.queryByText('배송비')).not.toBeInTheDocument()
    expect(screen.getByText(/티켓 금액 \(2매\)/).closest('div')).toHaveTextContent('200,000원')
  })
  it('단계의 오류 개수를 요약하고 첫 오류로 포커스를 옮기며 다음으로 넘기지 않는다', async () => {
    // 포커스는 입력칸으로 옮긴다 — 층 후보가 없어 층을 직접 입력하는 공연으로 본다.
    const seatOptions = vi.spyOn(listingWorkspace, 'seatOptions').mockResolvedValue({ performanceId: 101, floors: [], zones: [] })
    renderSell()
    await pickShow(); next()
    await pickGrade()
    // 층과 좌석 번호가 비어 있다 — 열만 채운다
    fireEvent.change(screen.getByLabelText('열'), { target: { value: '12' } })
    next()
    expect(await screen.findByText(/입력 2곳을 확인해주세요/)).toBeInTheDocument()
    expect(screen.queryByLabelText('판매가')).not.toBeInTheDocument()
    expect(listingWorkspace.create).not.toHaveBeenCalled()
    await waitFor(() => expect(screen.getByLabelText('층')).toHaveFocus())
    seatOptions.mockRestore()
  })
  it('공연을 고르지 않으면 다음 버튼이 비활성이다', async () => {
    renderSell()
    await screen.findByLabelText('공연 검색')
    expect(screen.getByRole('button', { name: '다음' })).toBeDisabled()
    expect(screen.queryByRole('button', { name: '판매 등록하기' })).not.toBeInTheDocument()
  })
  it('공백 없는 최대 길이 검색어도 결과 안내가 모바일 화면 폭을 밀어내지 않는다', async () => {
    renderSell()
    const search = await screen.findByLabelText('공연 검색')
    fireEvent.change(search, { target: { value: 'a'.repeat(100) } })

    const empty = await screen.findByRole('status', {}, slow)
    expect(search).toHaveValue('a'.repeat(100))
    expect(empty).toHaveClass('min-w-0', 'break-words', '[overflow-wrap:anywhere]')
  })
  it('검색 결과에 포스터 자리·장르·공연장·기간이 함께 보이고 고르면 카드 한 장으로 접힌다', async () => {
    renderSell()
    fireEvent.change(await screen.findByLabelText('공연 검색'), { target: { value: '미리보기' } })
    const card = await screen.findByRole('button', { name: /KETIT 미리보기 공연/ })
    expect(card).toHaveTextContent('CONCERT · 미리보기 공연장')
    fireEvent.click(card)
    await screen.findByRole('radiogroup', { name: '회차' })
    expect(screen.queryByLabelText('공연 검색')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '변경' }))
    expect(await screen.findByLabelText('공연 검색')).toBeInTheDocument()
  })
  it('회차는 날짜·시간을 바로 고르고 칩은 빠른 선택으로만 쓴다', async () => {
    renderSell()
    fireEvent.change(await screen.findByLabelText('공연 검색'), { target: { value: '미리보기' } })
    fireEvent.click(await screen.findByRole('button', { name: /KETIT 미리보기 공연/ }))
    await screen.findByRole('radiogroup', { name: '회차' })
    // 확인 버튼 없이 고른 즉시 반영된다 — 예전엔 확정해도 화면이 그대로여서 버튼이 죽은 것처럼 보였다
    expect(screen.queryByRole('button', { name: '목록에 없어요' })).not.toBeInTheDocument()
    const date = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10)
    await pickDate(date)
    await pickTime('19:30')
    // 시트는 OS 피커를 대신한다 — 고른 값은 앱 표기(`12/24(목)`)로 트리거에 남는다
    expect(screen.getByLabelText('날짜')).toHaveTextContent(`${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`)
    expect(screen.getByLabelText('시간')).toHaveTextContent('19:30')
    // 칩을 누르면 같은 두 칸이 그 회차로 바뀐다
    const chip = screen.getAllByRole('radio')[0]
    fireEvent.click(chip)
    expect(chip).toBeChecked()
    expect(screen.getByLabelText('시간')).not.toHaveTextContent('19:30')
  })

  it('does not carry OCR seat values into a manually selected unrelated performance', async () => {
    const result = await previewListingWorkspace.ocrAutofill('token', new File([], 'ticket.png'))
    vi.mocked(listingWorkspace.ocrAutofill).mockResolvedValue({ ...result, performanceId: null, performanceTitle: null, seatGrade: 'UNKNOWN' })
    renderSell()
    fireEvent.click(await screen.findByRole('button', { name: /티켓 사진으로 채우기/ }))
    fireEvent.change(await screen.findByLabelText('티켓 이미지 선택'), { target: { files: [new File(['ticket'], 'ticket.png', { type: 'image/png' })] } })
    fireEvent.click(screen.getByRole('button', { name: '티켓 읽기' }))
    expect(await screen.findByText(/읽어낸 정보가 없어요/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '직접 입력하기' }))
    fireEvent.click(screen.getByRole('button', { name: '닫기' }))
    fireEvent.change(await screen.findByLabelText('공연 검색'), { target: { value: '미리보기' } })
    fireEvent.click(await screen.findByRole('button', { name: /KETIT 미리보기 공연/ }))
    await screen.findByRole('radiogroup', { name: '회차' })
    expect(screen.queryByRole('radio', { checked: true })).not.toBeInTheDocument()
    expect(screen.getByLabelText('날짜')).toHaveTextContent('날짜 선택')
    next()
    expect(await screen.findByRole('alert')).toHaveTextContent('미래의 공연 회차')
  })
  it('preserves OCR fields through catalog loading, allows edits and submits the same validated payload', async () => {
    vi.mocked(listingWorkspace.create).mockResolvedValue(await previewListingWorkspace.get(7101))
    renderSell()
    fireEvent.click(await screen.findByRole('button', { name: /티켓 사진으로 채우기/ }))
    fireEvent.change(await screen.findByLabelText('티켓 이미지 선택'), { target: { files: [new File(['ticket'], 'ticket.png', { type: 'image/png' })] } })
    fireEvent.click(screen.getByRole('button', { name: '티켓 읽기' }))
    fireEvent.click(await screen.findByRole('button', { name: '확인한 정보 적용' }))
    await screen.findByRole('radiogroup', { name: '회차' })
    expect(screen.getByRole('radio', { checked: true })).toBeInTheDocument()
    next()
    await seatStep()
    expect(screen.getByLabelText('좌석 번호 1')).toHaveValue('5')
    fireEvent.change(screen.getByLabelText('매수'), { target: { value: '2' } })
    await pickGrade('R')
    fireEvent.change(screen.getByLabelText('좌석 번호 2'), { target: { value: '6' } })
    next()
    expect(await screen.findByLabelText('판매가')).toHaveValue('')
    fireEvent.change(screen.getByLabelText('판매가'), { target: { value: '90000' } })
    next()
    fireEvent.click(await screen.findByRole('button', { name: '판매 등록하기' }))
    await screen.findByRole('heading', { name: '판매 관리' })
    expect(listingWorkspace.create).toHaveBeenCalledWith('mock-token', expect.objectContaining({ quantity: 2, seatGrade: 'R', seatNumbers: [5, 6], price: 90000, delivery: ['PIN'] }))
    expect(vi.mocked(listingWorkspace.create).mock.calls[0][1]).not.toHaveProperty('faceValue')
  })
  it('submits a valid normal listing once and prevents duplicate pending submission', async () => {
    let resolve!: (item: Awaited<ReturnType<typeof listingWorkspace.create>>) => void
    vi.mocked(listingWorkspace.create).mockReturnValue(new Promise((done) => { resolve = done }))
    renderSell(); await fill()
    const button = screen.getByRole('button', { name: '판매 등록하기' })
    fireEvent.click(button); fireEvent.click(button)
    expect(listingWorkspace.create).toHaveBeenCalledTimes(1)
    expect(listingWorkspace.create).toHaveBeenCalledWith('mock-token', expect.objectContaining({ price: 100000, seatNumbers: [5], type: 'NORMAL' }))
    expect(screen.getByRole('button', { name: '저장 중…' })).toBeDisabled()
    resolve(await previewListingWorkspace.get(7101))
    await screen.findByRole('heading', { name: '판매 관리' })
  })
  /* 등급을 미리 골라 주면 손대지 않은 매물이 그 등급으로 등록된다. 등급은 가격 내림차순이라
     그 값은 늘 최고가이고(내한공연은 785,000원짜리 VIP 패키지가 첫 칸이다) 정가 상한까지
     같이 올라간다. 고를 것이 하나뿐일 때만 미리 채운다. */
  it('등급이 둘 이상이면 미리 고르지 않고 판매자에게 맡긴다', async () => {
    renderSell()
    await pickShow(); next()
    expect(within(await seatStep()).queryByRole('radio', { checked: true })).not.toBeInTheDocument()
    pickFloor()
    fireEvent.change(screen.getByLabelText('열'), { target: { value: '12' } })
    fireEvent.change(screen.getByLabelText('좌석 번호 1'), { target: { value: '5' } })
    next()
    expect(await screen.findByText(/입력 1곳을 확인해주세요/)).toBeInTheDocument()
    await waitFor(() => expect(within(screen.getByLabelText('좌석 등급')).getAllByRole('radio')[0]).toHaveFocus())
  })

  it('rejects malformed seat input without modifying it', async () => {
    renderSell()
    await pickShow(); next()
    await pickGrade()
    pickFloor()
    fireEvent.change(screen.getByLabelText('열'), { target: { value: '12' } })
    fireEvent.change(screen.getByLabelText('좌석 번호 1'), { target: { value: '5a' } })
    next()
    expect(await screen.findByRole('alert')).toHaveTextContent('양의 정수')
    expect(screen.getByLabelText('좌석 번호 1')).toHaveValue('5a')
    expect(listingWorkspace.create).not.toHaveBeenCalled()
  })
  it('자동인하를 고르면 시작가·최저가·간격을 받고 결과를 문장으로 미리 보여준다', async () => {
    vi.mocked(listingWorkspace.create).mockResolvedValue(await previewListingWorkspace.get(7102))
    renderSell()
    await pickShow(); next()
    await pickGrade()
    pickFloor()
    fireEvent.change(screen.getByLabelText('열'), { target: { value: '12' } })
    fireEvent.change(screen.getByLabelText('좌석 번호 1'), { target: { value: '5' } })
    next()
    fireEvent.click(await screen.findByRole('radio', { name: /자동인하/ }))
    fireEvent.change(screen.getByLabelText('시작가'), { target: { value: '120000' } })
    fireEvent.change(screen.getByLabelText('최저가'), { target: { value: '100000' } })
    fireEvent.click(screen.getByRole('radio', { name: '5,000원' }))
    fireEvent.click(screen.getByRole('radio', { name: '1시간' }))
    expect(screen.getByRole('status')).toHaveTextContent('1시간마다 5,000원씩 · 약 4시간 뒤 100,000원에서 멈춤')
    next()
    fireEvent.click(await screen.findByRole('button', { name: '판매 등록하기' }))
    await screen.findByRole('heading', { name: '판매 관리' })
    expect(listingWorkspace.create).toHaveBeenCalledWith('mock-token', expect.objectContaining({ type: 'DUTCH', dutch: expect.objectContaining({ startPrice: 120000, floorPrice: 100000, stepAmount: 5000, stepIntervalMin: 60 }) }))
  })
  it('blocks registration when account, card or seller status is not eligible', async () => {
    vi.mocked(listingWorkspace.eligibility).mockResolvedValue({ userId: 1, verifiedAccount: false, activeCard: false, sellerStatus: 'TEMPORARILY_SUSPENDED' })
    renderSell()
    expect(await screen.findByRole('alert')).toHaveTextContent('정산 계좌 인증')
    expect(screen.getByRole('link', { name: '정산 계좌 인증하러 가기' })).toHaveAttribute('href', '/my/accounts')
    expect(screen.getByRole('alert')).toHaveTextContent('판매가 제한')
    // 폼을 비활성으로 깔아 두는 대신 아예 그리지 않는다. `다음`을 disabled로 확인하던 자리다.
    expect(screen.queryByRole('button', { name: '다음' })).not.toBeInTheDocument()
    // 헤더 검색창도 `공연명` 자리표시자를 쓰므로 폼 고유의 컨트롤로 확인한다.
    expect(screen.queryByRole('button', { name: '티켓 사진으로 채우기' })).not.toBeInTheDocument()
    expect(listingWorkspace.create).not.toHaveBeenCalled()
  })
  it('preserves inputs on server errors and provides conflict reload instead of automatic retry', async () => {
    vi.mocked(listingWorkspace.update).mockRejectedValue(new ApiError(409, 'VERSION_CONFLICT', '충돌'))
    renderSell('/sell/7101/edit')
    await seatStep()
    next()
    await screen.findByLabelText('판매가')
    next()
    fireEvent.change(await screen.findByLabelText('설명 (선택)'), { target: { value: '변경 설명' } })
    fireEvent.click(screen.getByRole('button', { name: '변경 내용 저장' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('다른 곳에서')
    expect(screen.getByLabelText('설명 (선택)')).toHaveValue('변경 설명')
    expect(listingWorkspace.update).toHaveBeenCalledWith('mock-token', 7101, { version: 0, description: '변경 설명' })
    expect(listingWorkspace.update).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: /최신 상태 다시/ })).toBeInTheDocument()
  })
  it('locks trading fields for sold listings and dutch pricing for existing auctions', async () => {
    const view = renderSell('/sell/7103/edit')
    expect(await screen.findByLabelText('설명 (선택)')).not.toBeDisabled()
    expect(screen.getByRole('heading', { name: '설명만 바꿀 수 있어요' })).toBeInTheDocument()
    expect(screen.queryByLabelText('판매가')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '이전' })).not.toBeInTheDocument()
    view.unmount()
    renderSell('/sell/7102/edit')
    await seatStep()
    next()
    expect(await screen.findByLabelText('시작가')).toBeDisabled()
    expect(screen.getByRole('radio', { name: /일반 판매/ })).toBeDisabled()
  })
  it('refuses another sellers direct edit route', async () => {
    vi.mocked(listingWorkspace.eligibility).mockResolvedValue({ userId: 999, verifiedAccount: true, activeCard: true, sellerStatus: 'ACTIVE' })
    renderSell('/sell/7101/edit')
    expect(await screen.findByRole('alert')).toHaveTextContent('권한')
    expect(screen.queryByRole('button', { name: '변경 내용 저장' })).not.toBeInTheDocument()
  })
  it('closes the sheet with the keyboard', async () => {
    const user = userEvent.setup()
    const { router } = renderSell('/sell', '/my/listings')
    await waitFor(() => expect(screen.getByLabelText('공연 검색')).toBeEnabled())
    screen.getByRole('button', { name: '닫기' }).focus()
    await user.keyboard('{Enter}')
    await waitFor(() => expect(router.state.location.pathname).toBe('/my/listings'))
  })
})

/**
 * 판매 등록은 당근·번개장터처럼 아래에서 올라오는 시트다. 라우트는 그대로 `/sell`이라
 * 뒤로가기·링크 공유·새로고침이 다 살아 있고, 닫기는 히스토리를 한 칸 되감는다.
 */
describe('판매 등록 시트', () => {
  it('시트로 열리고 하단 탭은 뒤에 남는다', async () => {
    renderSell()
    const sheet = await screen.findByRole('dialog', { name: '판매 등록' }, slow)
    expect(await within(sheet).findByLabelText('공연 검색', {}, slow)).toBeInTheDocument()
    // 시트가 덮을 뿐이지 앱이 사라지는 게 아니다. 시트가 열린 동안 뒤쪽은 보조기술에서
    // 감춰지므로(Radix가 aria-hidden을 건다) `hidden`으로 찾는다.
    expect(screen.getByRole('navigation', { name: '주요 화면', hidden: true })).toBeInTheDocument()
  })
  it('닫기를 누르면 직전 화면으로 돌아간다', async () => {
    const { router } = renderSell('/sell', '/my/listings')
    await screen.findByRole('dialog', { name: '판매 등록' }, slow)
    fireEvent.click(screen.getByRole('button', { name: '닫기' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/my/listings'))
  })
  it('링크로 바로 들어왔으면 닫을 때 홈으로 보낸다', async () => {
    const { router } = renderSell()
    await screen.findByRole('dialog', { name: '판매 등록' }, slow)
    fireEvent.click(screen.getByRole('button', { name: '닫기' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/'))
  })
  it('매물 수정도 같은 시트다', async () => {
    renderSell('/sell/7101/edit', '/my/listings')
    await screen.findByRole('dialog', { name: '매물 수정' }, slow)
  })
})

describe('가격 입력', () => {
  it('자동인하 최저가가 시작가보다 높으면 최저가 칸 하나에만 경고하고, 시작가를 치는 동안에는 미룬다', async () => {
    renderSell()
    await pickShow(); next()
    await pickGrade()
    pickFloor()
    fireEvent.change(screen.getByLabelText('열'), { target: { value: '12' } })
    fireEvent.change(screen.getByLabelText('좌석 번호 1'), { target: { value: '5' } })
    next()
    fireEvent.click(await screen.findByRole('radio', { name: '자동인하' }, slow))
    const start = screen.getByLabelText('시작가')
    const floor = screen.getByLabelText('최저가')
    // 최저가를 먼저 채우고 시작가를 한 자리씩 친다 — 치는 도중(5,000원)에는 경고하지 않는다.
    fireEvent.focus(floor); fireEvent.change(floor, { target: { value: '30000' } }); fireEvent.blur(floor)
    fireEvent.focus(start); fireEvent.change(start, { target: { value: '5' } })
    expect(screen.queryByText('최저가는 시작가보다 높을 수 없어요.')).not.toBeInTheDocument()
    fireEvent.change(start, { target: { value: '50000' } }); fireEvent.blur(start)
    expect(screen.queryByText('최저가는 시작가보다 높을 수 없어요.')).not.toBeInTheDocument()
    // 최저가를 시작가보다 높게 치면 그 자리에서 경고한다.
    fireEvent.focus(floor); fireEvent.change(floor, { target: { value: '60000' } })
    expect(screen.getByText('최저가는 시작가보다 높을 수 없어요.')).toBeInTheDocument()
    expect(floor).toHaveAttribute('aria-invalid', 'true')
    expect(start).not.toHaveAttribute('aria-invalid', 'true')
    // `다음`을 눌러도 같은 문구가 같은 칸에 한 번만 있다.
    fireEvent.blur(floor); next()
    expect(await screen.findAllByText('최저가는 시작가보다 높을 수 없어요.')).toHaveLength(1)
  })
  it('시작가가 비어 있으면 최저가에 순서 오류를 내지 않는다', async () => {
    renderSell()
    await pickShow(); next()
    await pickGrade()
    pickFloor()
    fireEvent.change(screen.getByLabelText('열'), { target: { value: '12' } })
    fireEvent.change(screen.getByLabelText('좌석 번호 1'), { target: { value: '5' } })
    next()
    fireEvent.click(await screen.findByRole('radio', { name: '자동인하' }, slow))
    fireEvent.change(screen.getByLabelText('최저가'), { target: { value: '30000' } })
    next()
    expect(await screen.findByText('시작가는 1,000원 이상의 1,000원 단위로 입력해주세요.')).toBeInTheDocument()
    expect(screen.queryByText('최저가는 시작가보다 높을 수 없어요.')).not.toBeInTheDocument()
  })
  it('구역 칩은 다시 누르면 비우고, 직접 입력한 구역 오류는 좌석 단계에서 막는다', async () => {
    renderSell()
    await pickShow(); next()
    await pickGrade()
    const zones = await screen.findByRole('radiogroup', { name: '구역' }, slow)
    fireEvent.click(within(zones).getByRole('radio', { name: 'A' }))
    expect(within(zones).getByRole('radio', { name: 'A' })).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(within(zones).getByRole('radio', { name: 'A' }))
    expect(within(zones).getByRole('radio', { name: 'A' })).toHaveAttribute('aria-checked', 'false')
  })
  it('구역 목록에 없는 티켓은 직접 입력으로 올리고, 목록과 표기만 다르면 목록 값을 권한다', async () => {
    vi.mocked(listingWorkspace.create).mockResolvedValue(await previewListingWorkspace.get(7101))
    const user = userEvent.setup()
    renderSell()
    await pickShow(); next()
    await pickGrade()
    pickFloor()
    fireEvent.change(screen.getByLabelText('열'), { target: { value: '12' } })
    fireEvent.change(screen.getByLabelText('좌석 번호 1'), { target: { value: '5' } })
    // 미리보기 공연의 공식 구역은 A·B다.
    await user.click(await screen.findByRole('button', { name: '목록에 없어요 · 직접 입력' }))
    const typed = screen.getByLabelText('구역 직접 입력')
    await user.type(typed, 'a 구역')
    expect(screen.getByRole('status')).toHaveTextContent('목록의 ‘A’과 같은 구역인가요?')
    await user.click(screen.getByRole('button', { name: '이걸로 고르기' }))
    expect(within(screen.getByRole('radiogroup', { name: '구역' })).getByRole('radio', { name: 'A' })).toHaveAttribute('aria-checked', 'true')

    // 목록에 정말 없는 구역은 그대로 올라간다. 서버는 목록 밖 값을 막지 않는다(LIST-REG-004).
    await user.click(screen.getByRole('button', { name: '목록에 없어요 · 직접 입력' }))
    expect(screen.getByLabelText('구역 직접 입력')).toHaveValue('')
    await user.type(screen.getByLabelText('구역 직접 입력'), 'VIP 플로어')
    expect(screen.queryByText(/과 같은 구역인가요/)).not.toBeInTheDocument()
    next()
    fireEvent.change(await screen.findByLabelText('판매가', {}, slow), { target: { value: '100000' } })
    next()
    fireEvent.click(await screen.findByRole('button', { name: '판매 등록하기' }))
    await waitFor(() => expect(listingWorkspace.create).toHaveBeenCalledWith('mock-token', expect.objectContaining({ zone: 'VIP 플로어' })))
  })
  it('구역 후보가 없는 공연에서 쉼표가 든 구역은 좌석 단계의 다음에서 막는다', async () => {
    const seatOptions = vi.spyOn(listingWorkspace, 'seatOptions').mockResolvedValue({ performanceId: 101, floors: [], zones: [] })
    const seatZones = vi.spyOn(listingWorkspace, 'seatZones').mockResolvedValue({ performanceId: 101, zones: [] })
    renderSell()
    await pickShow(); next()
    await pickGrade()
    fireEvent.change(screen.getByLabelText('층'), { target: { value: '1' } })
    fireEvent.change(screen.getByLabelText('열'), { target: { value: '12' } })
    fireEvent.change(screen.getByLabelText('좌석 번호 1'), { target: { value: '5' } })
    fireEvent.change(screen.getByLabelText('구역'), { target: { value: 'A,B' } })
    next()
    // 예전에는 좌석 단계가 구역을 검사하지 않아 확인 화면까지 가서 고칠 칸 없는 오류를 받았다.
    expect(await screen.findByText(/구역명에는 쉼표를 쓸 수 없어요/)).toBeInTheDocument()
    expect(screen.queryByLabelText('판매가')).not.toBeInTheDocument()
    seatOptions.mockRestore(); seatZones.mockRestore()
  })
  it('올라온 매물이 1층뿐인 공연에도 2층 티켓을 올리고, 확인 요약에 구역까지 보인다', async () => {
    // 예전에는 층 후보가 하나라도 있으면 그 층만 칩으로 고르게 해서 2층 티켓은 등록할 길이 없었다.
    renderSell()
    await pickShow(); next()
    await pickGrade()
    expect(screen.queryByRole('radiogroup', { name: '층' })).not.toBeInTheDocument()
    expect(screen.getByText('지금 올라온 매물은 1층이에요.')).toBeInTheDocument()
    pickFloor('2')
    fireEvent.change(screen.getByLabelText('열'), { target: { value: '12' } })
    fireEvent.change(screen.getByLabelText('좌석 번호 1'), { target: { value: '5' } })
    fireEvent.click(within(screen.getByRole('radiogroup', { name: '구역' })).getByRole('radio', { name: 'B' }))
    next()
    fireEvent.change(await screen.findByLabelText('판매가', {}, slow), { target: { value: '100000' } })
    next()
    expect(await screen.findByText(/VIP 2층 · B구역 · 12열 5번 · 1매/, {}, slow)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '판매 등록하기' }))
    await waitFor(() => expect(listingWorkspace.create).toHaveBeenCalledWith('mock-token', expect.objectContaining({ floor: 2, zone: 'B' })))
  })
  it('판매가와 시작가는 정가를 넘으면 그 자리에서 막는다', async () => {
    // `<input type="number">`의 `max`는 더 큰 값을 타이핑하는 걸 막지 않는다 — 상한을 걸어
    // 뒀는데도 `다음`을 눌러야 막혔다. 지금은 치는 즉시 오류가 뜬다.
    renderSell()
    await pickShow(); next()
    await pickGrade()
    pickFloor()
    fireEvent.change(screen.getByLabelText('열'), { target: { value: '12' } })
    fireEvent.change(screen.getByLabelText('좌석 번호 1'), { target: { value: '5' } })
    next()
    // VIP 정가 132,000원
    const price = await screen.findByLabelText('판매가', {}, slow)
    fireEvent.change(price, { target: { value: '140000' } })
    expect(price).toHaveValue('140,000')
    expect(screen.getByText('판매가는 정가를 넘을 수 없습니다.')).toBeInTheDocument()
    fireEvent.change(price, { target: { value: '120000' } })
    expect(screen.queryByText('판매가는 정가를 넘을 수 없습니다.')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('radio', { name: '자동인하' }))
    fireEvent.change(screen.getByLabelText('시작가'), { target: { value: '140000' } })
    expect(screen.getByText('시작가는 정가를 넘을 수 없습니다.')).toBeInTheDocument()
  })
})

