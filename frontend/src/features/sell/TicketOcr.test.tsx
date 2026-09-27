import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, type OcrAutofillResult } from '../../api'
import TicketOcr from './TicketOcr'
import { previewListingWorkspace } from './previewListingWorkspace'

const empty: OcrAutofillResult = { performanceId: null, performanceTitle: null, sessionStartsAt: null, seatType: null, seatGrade: null, floor: null, zone: null, rowNo: null, seatNumbers: null, entryNo: null, faceValue: null }
const image = new File(['ticket'], 'ticket.png', { type: 'image/png' })
beforeEach(() => { vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:test'), revokeObjectURL: vi.fn() })) })
afterEach(() => vi.unstubAllGlobals())
function setup(read = vi.fn().mockResolvedValue(empty)) {
  const onApply = vi.fn()
  render(<TicketOcr api={{ ...previewListingWorkspace, ocrAutofill: read }} token="token" disabled={false} onApply={onApply} />)
  return { read, onApply }
}
function upload(file = image) { fireEvent.change(screen.getByLabelText('티켓 이미지 선택'), { target: { files: [file] } }) }
function readTicket() { fireEvent.click(screen.getByRole('button', { name: '티켓 읽기' })) }
describe('ticket OCR interaction', () => {
  it.each(['partial', 'empty', 'network'])('exposes development preview case %s without an API call', async (value) => {
    const { read } = setup()
    fireEvent.change(screen.getByLabelText('검증용 예시 응답'), { target: { value } })
    upload(); readTicket()
    await waitFor(() => expect(screen.queryByRole('button', { name: '티켓 읽는 중…' })).not.toBeInTheDocument())
    if (value === 'partial') {
      expect(screen.queryByText('읽은 정보 확인')).not.toBeInTheDocument()
      expect(screen.getByText(/공연을 찾지 못했어요/)).toBeInTheDocument()
    }
    if (value === 'empty') {
      expect(screen.queryByText('읽은 정보 확인')).not.toBeInTheDocument()
      // 판독 실패는 통신 오류가 아니므로 alert가 아니다. 그래도 화면이 침묵하면 안 된다.
      expect(screen.queryByRole('alert')).not.toBeInTheDocument()
      expect(screen.getByText(/읽어낸 정보가 없어요/)).toBeInTheDocument()
    }
    if (value === 'network') expect(screen.getByRole('alert')).toHaveTextContent('서버에 연결할 수 없습니다')
    expect(read).not.toHaveBeenCalled()
  })
  it('읽어낸 값이 하나도 없으면 침묵하지 않고 다음 행동을 알려준다', async () => {
    const { onApply } = setup(vi.fn().mockResolvedValue(empty))
    upload(); readTicket()

    expect(await screen.findByText(/읽어낸 정보가 없어요/)).toBeInTheDocument()
    expect(screen.queryByText('읽은 정보 확인')).not.toBeInTheDocument()
    expect(onApply).not.toHaveBeenCalled()
    // 직접 입력으로 빠져나갈 길이 같이 떠야 한다.
    expect(screen.getByRole('button', { name: '직접 입력하기' })).toBeInTheDocument()
  })

  it('reviews partial results before applying and sends the selected image', async () => {
    const result = { ...empty, performanceId: 101, performanceTitle: '인사이드 미 [대전]', faceValue: 132000 }
    const { read, onApply } = setup(vi.fn().mockResolvedValue(result))
    upload(); readTicket()
    await screen.findByText('읽은 정보 확인')
    expect(read).toHaveBeenCalledWith('token', image)
    expect(onApply).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: '확인한 정보 적용' }))
    expect(onApply).toHaveBeenCalledWith(result)
  })
  it('does not apply seat data when OCR could not identify a catalog performance', async () => {
    const { onApply } = setup(vi.fn().mockResolvedValue({ ...empty, seatType: 'RESERVED', rowNo: 12, seatNumbers: [5] }))
    upload(); readTicket()

    // 좌석은 읽었으므로 "읽어낸 정보가 없어요"는 틀린 말이다. 막힌 이유(공연)를 그대로 말한다.
    expect(await screen.findByText(/공연을 찾지 못했어요/)).toBeInTheDocument()
    expect(screen.queryByText(/읽어낸 정보가 없어요/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '확인한 정보 적용' })).not.toBeInTheDocument()
    expect(onApply).not.toHaveBeenCalled()
  })
  it('silently returns to manual entry on an all-null success', async () => {
    const { onApply } = setup(); upload(); readTicket()
    await waitFor(() => expect(screen.getByRole('button', { name: '티켓 읽기' })).toBeEnabled())
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.queryByText('읽은 정보 확인')).not.toBeInTheDocument()
    expect(onApply).not.toHaveBeenCalled()
  })
  it.each([
    [new ApiError(422, 'IMAGE_TOO_LARGE', ''), '5MB 이하'],
    [new ApiError(422, 'IMAGE_TYPE_NOT_ALLOWED', ''), 'JPEG 또는 PNG'],
    [new ApiError(429, 'RATE_LIMITED', ''), '1분에 5회'],
    [new ApiError(401, 'UNAUTHENTICATED', ''), '로그인 상태'],
    [new Error('network'), '연결을 확인'],
  ])('supports manual fallback and retry for request errors %s', async (error, message) => {
    const { read } = setup(vi.fn().mockRejectedValueOnce(error).mockResolvedValue(empty))
    upload(); readTicket()
    expect(await screen.findByRole('alert')).toHaveTextContent(message)
    expect(screen.getByRole('button', { name: '직접 입력하기' })).toBeEnabled()
    fireEvent.click(screen.getByRole('button', { name: '티켓 다시 읽기' }))
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
    expect(read).toHaveBeenCalledTimes(2)
  })
  it('ignores late responses after manual fallback and prevents duplicate requests', async () => {
    let resolve!: (result: OcrAutofillResult) => void
    const { read, onApply } = setup(vi.fn(() => new Promise<OcrAutofillResult>((done) => { resolve = done })))
    upload(); readTicket()
    fireEvent.click(screen.getByRole('button', { name: '티켓 읽는 중…' }))
    expect(read).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: '직접 입력하기' }))
    await act(async () => resolve({ ...empty, faceValue: 132000 }))
    expect(screen.queryByText('읽은 정보 확인')).not.toBeInTheDocument()
    expect(onApply).not.toHaveBeenCalled()
  })
  it('한 장만 받으므로 새로 고르면 앞 사진을 바꾸고, 허용 형식을 안내한다', () => {
    setup()
    expect(screen.getByText(/JPEG·PNG · 새로 고르면 바뀌어요/)).toBeInTheDocument()
    upload(new File(['a'], 'first.png', { type: 'image/png' }))
    upload(new File(['b'], 'second.png', { type: 'image/png' }))
    // 예전에는 더해 붙여 `사진은 1개까지`로 거절돼 `빼기`를 먼저 눌러야 했다.
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.queryByAltText('first.png')).not.toBeInTheDocument()
    expect(screen.getByAltText('second.png')).toBeInTheDocument()
  })
  it('요청 본문이 서버 상한을 넘은 413도 용량 안내로 보인다', async () => {
    setup(vi.fn().mockRejectedValue(new ApiError(413, 'PAYLOAD_TOO_LARGE', '요청이 너무 큽니다.')))
    upload(); readTicket()
    expect(await screen.findByRole('alert')).toHaveTextContent('5MB 이하의 이미지를 선택해주세요.')
  })
  it('rejects invalid file metadata before any request', () => {
    const { read } = setup()
    upload(new File(['pdf'], 'ticket.pdf', { type: 'application/pdf' }))
    expect(screen.getByRole('alert')).toHaveTextContent('ticket.pdf: JPEG·PNG 파일만 올릴 수 있어요.')
    expect(screen.getByRole('button', { name: '티켓 읽기' })).toBeDisabled()
    expect(read).not.toHaveBeenCalled()
  })
})
