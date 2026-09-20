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
it('submits an optional empty comment and refetches reviews and profile after success', async () => {
  const create = vi.spyOn(reviewWorkspace, 'create'); const list = vi.spyOn(reviewWorkspace, 'list'); const seller = vi.spyOn(reviewWorkspace, 'seller')
  open(); const user = userEvent.setup()
  await user.click(await screen.findByRole('radio', { name: '3점' })); await user.click(screen.getByRole('button', { name: '리뷰 등록' }))
  expect(await screen.findByText('리뷰 작성이 완료되었습니다.')).toBeInTheDocument()
  await screen.findByText('예시 구매자')
  expect(create).toHaveBeenCalledWith('preview-review', 9107, { score: 3 })
  expect(list).toHaveBeenCalledWith(733, undefined); expect(seller).toHaveBeenCalledWith(733)
  expect(screen.getByText('Encore Vibe 65 / 100')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /수정|삭제|리뷰 등록/ })).not.toBeInTheDocument()
})
it('validates rating and 1000-character limit before requesting', async () => {
  const create = vi.spyOn(reviewWorkspace, 'create'); open(); const user = userEvent.setup()
  await user.click(await screen.findByRole('button', { name: '리뷰 등록' })); expect(screen.getByRole('alert')).toHaveTextContent('1~5점')
  await user.click(screen.getByRole('radio', { name: '5점' }))
  await user.click(screen.getByRole('textbox', { name: '리뷰 내용 (선택)' })); await user.paste('가'.repeat(1001))
  await user.click(screen.getByRole('button', { name: '리뷰 등록' })); expect(screen.getByRole('alert')).toHaveTextContent('1000자')
  expect(create).not.toHaveBeenCalled()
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
