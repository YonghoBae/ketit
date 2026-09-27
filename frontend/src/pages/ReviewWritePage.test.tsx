import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, expect, it, vi } from 'vitest'
import { ApiError } from '../api/client'
import * as workspace from '../features/reviews/workspace'
import ReviewWritePage from './ReviewWritePage'
import ReviewOrdersPage from './ReviewOrdersPage'

const { reviewWorkspace } = workspace
beforeEach(() => { vi.restoreAllMocks(); Object.assign(reviewWorkspace, workspace.createReviewPreview()); vi.spyOn(workspace, 'hasKnownReview').mockReturnValue(false) })
function open(path = '/trade/9107/review') {
  return render(<MemoryRouter initialEntries={[path]}><Routes><Route path="/trade/:orderId/review" element={<ReviewWritePage />} /><Route path="/my/reviews/write" element={<ReviewOrdersPage />} /></Routes></MemoryRouter>)
}
it('별을 누르면 그 별까지 칠하고 점수를 보여 준다', async () => {
  open(); const user = userEvent.setup()
  await user.click(await screen.findByRole('radio', { name: '4점' }))
  expect(screen.getByRole('radio', { name: '4점' })).toBeChecked(); expect(screen.getByText('4점', { selector: 'span.font-bold' })).toBeInTheDocument()
  const stars = screen.getAllByRole('radio').map(radio => radio.closest('label')!.querySelector('svg')!.getAttribute('class'))
  expect(stars.map(c => c!.includes('text-amber-400'))).toEqual([true, true, true, true, false])
})
it('submits an optional empty comment and refetches reviews and profile after success', async () => {
  const create = vi.spyOn(reviewWorkspace, 'create'); const list = vi.spyOn(reviewWorkspace, 'list'); const seller = vi.spyOn(reviewWorkspace, 'seller')
  open(); const user = userEvent.setup()
  await user.click(await screen.findByRole('radio', { name: '3점' })); await user.click(screen.getByRole('button', { name: '리뷰 등록' }))
  expect(await screen.findByText('리뷰 작성이 완료되었습니다.')).toBeInTheDocument()
  await screen.findByText('예시 구매자')
  expect(create).toHaveBeenCalledWith('preview-review', 9107, { score: 3 })
  expect(list).toHaveBeenCalledWith(733, undefined); expect(seller).toHaveBeenCalledWith(733)
  expect(screen.getByRole('img', { name: '5점 만점에 4.2점' })).toBeInTheDocument(); expect(screen.queryByText(/Vibe/)).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /수정|삭제|리뷰 등록/ })).not.toBeInTheDocument()
})
it('requires a rating before requesting', async () => {
  const create = vi.spyOn(reviewWorkspace, 'create'); open(); const user = userEvent.setup()
  await user.click(await screen.findByRole('button', { name: '리뷰 등록' })); expect(screen.getByRole('alert')).toHaveTextContent('1~5점')
  expect(create).not.toHaveBeenCalled()
})
it('1000자를 넘겨 쓸 수 없다', async () => {
  open(); const user = userEvent.setup()
  const box = await screen.findByRole('textbox', { name: '리뷰 내용 (선택)' })
  await user.click(box); await user.paste('가'.repeat(1001))
  expect((box as HTMLTextAreaElement).value).toHaveLength(1000)
})
it.each(['PAID', 'TICKET_SENT', 'DISPUTED', 'REFUND_PENDING', 'CANCELLED', 'REFUNDED'] as const)('never opens a write form for %s', async status => {
  vi.spyOn(reviewWorkspace, 'order').mockResolvedValue({ id: 9107, buyerId: 4021, sellerId: 733, status })
  open(); expect(await screen.findByRole('alert')).toHaveTextContent('구매확정 후')
  expect(screen.queryByRole('radio')).not.toBeInTheDocument()
})
it('does not allow a seller or third party to write even for confirmed orders', async () => {
  open('/trade/9109/review'); expect(await screen.findByRole('alert')).toHaveTextContent('권한이 없습니다')
  expect(screen.queryByRole('button', { name: '리뷰 등록' })).not.toBeInTheDocument()
})
it('rechecks state before submission and does not POST if changed', async () => {
  const order = vi.spyOn(reviewWorkspace, 'order'); const create = vi.spyOn(reviewWorkspace, 'create')
  open(); await userEvent.click(await screen.findByRole('radio', { name: '5점' }))
  order.mockResolvedValue({ id: 9107, buyerId: 4021, sellerId: 733, status: 'DISPUTED' })
  await userEvent.click(screen.getByRole('button', { name: '리뷰 등록' }))
  await screen.findByRole('alert'); expect(create).not.toHaveBeenCalled()
})
it('treats duplicate creation as complete and refetches public data', async () => {
  vi.spyOn(reviewWorkspace, 'create').mockRejectedValue(new ApiError(409, 'REVIEW_ALREADY_EXISTS', '중복'))
  const list = vi.spyOn(reviewWorkspace, 'list'); open()
  await userEvent.click(await screen.findByRole('radio', { name: '5점' })); await userEvent.click(screen.getByRole('button', { name: '리뷰 등록' }))
  await screen.findByText('이미 작성된 리뷰가 있습니다.'); await waitFor(() => expect(list).toHaveBeenCalled())
  expect(screen.queryByRole('button', { name: '리뷰 등록' })).not.toBeInTheDocument()
})
it('blocks double submission while waiting for the server', async () => {
  const create = vi.spyOn(reviewWorkspace, 'create').mockImplementation(() => new Promise(() => {}))
  open(); await userEvent.click(await screen.findByRole('radio', { name: '5점' }))
  await userEvent.dblClick(screen.getByRole('button', { name: '리뷰 등록' }))
  await waitFor(() => expect(create).toHaveBeenCalledTimes(1))
  expect(screen.getByRole('button', { name: '리뷰 등록' })).toBeDisabled()
})
it.each([401, 403, 409, 500])('does not automatically resend after error %s', async status => {
  const create = vi.spyOn(reviewWorkspace, 'create').mockRejectedValue(new ApiError(status, status === 401 ? 'UNAUTHENTICATED' : 'FAILED', '처리 실패'))
  open(); await userEvent.click(await screen.findByRole('radio', { name: '5점' })); await userEvent.click(screen.getByRole('button', { name: '리뷰 등록' }))
  await screen.findByRole('alert'); expect(create).toHaveBeenCalledTimes(1)
  expect(screen.queryByRole('radio')).not.toBeInTheDocument()
  if (status === 401) expect(screen.getByRole('link', { name: '다시 로그인' })).toHaveAttribute('href', '/login')
})
it('keeps successful creation complete if the subsequent list refresh fails', async () => {
  vi.spyOn(reviewWorkspace, 'list').mockRejectedValue(new ApiError(500, 'FAILED', '목록 오류'))
  open(); await userEvent.click(await screen.findByRole('radio', { name: '4점' })); await userEvent.click(screen.getByRole('button', { name: '리뷰 등록' }))
  await screen.findByRole('alert'); expect(screen.getByText('리뷰 작성이 완료되었습니다.')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: '리뷰 등록' })).not.toBeInTheDocument()
})
it('filters non-confirmed responses and hides known already-written entries', async () => {
  vi.spyOn(workspace, 'hasKnownReview').mockReturnValue(true)
  vi.spyOn(reviewWorkspace, 'orders').mockResolvedValue({ items: [{ id: 9107, status: 'CONFIRMED', sellerId: 733, listing: { performanceTitle: '확정 공연' } }, { id: 9108, status: 'PAID', sellerId: 733, listing: { performanceTitle: '미확정 공연' } }], nextCursor: null, hasNext: false })
  open('/my/reviews/write'); await screen.findByText('확정 공연')
  expect(screen.queryByText('미확정 공연')).not.toBeInTheDocument(); expect(screen.queryByRole('link', { name: '리뷰 작성' })).not.toBeInTheDocument()
})
it('걸러서 빈 페이지 뒤에 다음 페이지가 있으면 이어서 불러와 확정 주문을 보여 준다', async () => {
  const orders = vi.spyOn(reviewWorkspace, 'orders').mockImplementation(async (_token, cursor) => cursor === 'p2'
    ? { items: [{ id: 9110, status: 'CONFIRMED', sellerId: 733, listing: { performanceTitle: '뒤 페이지 확정 공연' } }], nextCursor: null, hasNext: false }
    : { items: [{ id: 9108, status: 'PAID', sellerId: 733, listing: { performanceTitle: '미확정 공연' } }], nextCursor: 'p2', hasNext: true })
  open('/my/reviews/write')
  expect(await screen.findByText('뒤 페이지 확정 공연')).toBeInTheDocument()
  expect(orders).toHaveBeenLastCalledWith('preview-review', 'p2')
  expect(screen.queryByText('이 페이지에 확정 주문이 없습니다.')).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: '이전 페이지' })).toBeDisabled()
})
it('폼 위에 어떤 공연·회차·판매자에 대한 리뷰인지 한 줄로 보여 준다', async () => {
  const performance = vi.spyOn(reviewWorkspace, 'performance')
  open()
  await screen.findByRole('radio', { name: '5점' })
  const target = (await screen.findByText('리뷰 대상')).closest('p')
  expect(target).toHaveTextContent('KETIT 예시 공연')
  expect(target).toHaveTextContent('판매자 예시 판매자')
  expect(target).toHaveTextContent(/10\. 11\./)
  expect(performance).toHaveBeenCalledWith(101)
})
it('공연 제목을 못 읽어도 판매자와 회차는 보여 주고 폼은 그대로 연다', async () => {
  vi.spyOn(reviewWorkspace, 'performance').mockRejectedValue(new ApiError(404, 'PERFORMANCE_NOT_FOUND', '없음'))
  open()
  const target = (await screen.findByText('리뷰 대상')).closest('p')
  expect(target).toHaveTextContent('판매자 예시 판매자')
  expect(target).not.toHaveTextContent('KETIT 예시 공연')
  expect(screen.getByRole('button', { name: '리뷰 등록' })).toBeInTheDocument()
})
