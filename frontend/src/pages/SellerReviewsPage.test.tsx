import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, expect, it, vi } from 'vitest'
import { ApiError } from '../api/client'
import { createReviewPreview, reviewWorkspace } from '../features/reviews/workspace'
import SellerReviewsPage from './SellerReviewsPage'
import SellerReviewSection from '../features/profile/SellerReviewSection'
beforeEach(() => { vi.restoreAllMocks(); Object.assign(reviewWorkspace, createReviewPreview()) })
function open(id = '733') { render(<MemoryRouter initialEntries={[`/users/${id}/reviews`]}><Routes><Route path="/users/:userId/reviews" element={<SellerReviewsPage />} /></Routes></MemoryRouter>) }
it('supports next and previous cursor pages', async () => {
  const list = vi.spyOn(reviewWorkspace, 'list'); open()
  await screen.findByText('관람객1'); expect(screen.getAllByRole('article')).toHaveLength(20)
  await userEvent.click(screen.getByRole('button', { name: '다음 페이지' })); await screen.findByText('관람객21')
  expect(list).toHaveBeenLastCalledWith(733, '20'); expect(screen.getAllByRole('article')).toHaveLength(1)
  await userEvent.click(screen.getByRole('button', { name: '이전 페이지' })); await screen.findByText('관람객1')
  expect(list).toHaveBeenLastCalledWith(733, undefined)
})
it('renders no-review and null-score states without zero-star reputation', async () => {
  open('734'); await screen.findByText('아직 받은 리뷰가 없습니다.')
  expect(screen.getByText(/평점 평가 없음/)).toBeInTheDocument(); expect(screen.getByRole('button', { name: '다음 페이지' })).toBeDisabled()
})
it('does not expose order or reviewer ids or private profile properties', async () => {
  const original = await reviewWorkspace.list(733)
  vi.spyOn(reviewWorkspace, 'list').mockResolvedValue({ ...original, items: [{ ...original.items[0], comment: '<script>alert(1)</script>', orderId: 987654321, reviewerId: 987654322 } as typeof original.items[number]] })
  const me = vi.spyOn(reviewWorkspace, 'me'); open(); await screen.findByText('<script>alert(1)</script>')
  expect(document.body.textContent).not.toMatch(/987654321|987654322/); expect(document.querySelector('script')).toBeNull(); expect(me).not.toHaveBeenCalled()
})
it.each([401, 403, 404, 500])('handles a public API error %s', async status => {
  vi.spyOn(reviewWorkspace, 'list').mockRejectedValue(new ApiError(status, 'FAILED', '리뷰 조회 실패'))
  open(); expect(await screen.findByRole('alert')).toHaveTextContent('리뷰 조회 실패'); expect(screen.queryByRole('article')).not.toBeInTheDocument()
})
it('rejects repeated cursors instead of looping through the same page', async () => {
  const page = await reviewWorkspace.list(733)
  vi.spyOn(reviewWorkspace, 'list').mockResolvedValue(page)
  open(); await screen.findByText('관람객1'); await userEvent.click(screen.getByRole('button', { name: '다음 페이지' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('페이지 정보'); expect(screen.getByRole('button', { name: '다음 페이지' })).toBeDisabled()
})
it('리뷰 화면 안에는 같은 화면으로 가는 판매자 리뷰 보기 링크를 두지 않는다', async () => {
  open(); await screen.findByText('관람객1')
  expect(screen.queryByRole('link', { name: '판매자 리뷰 보기' })).not.toBeInTheDocument()
})
it('리뷰 화면이 아닌 곳에서는 판매자 리뷰 보기 링크를 둔다', async () => {
  render(<MemoryRouter initialEntries={['/users/733']}><Routes><Route path="/users/:userId" element={<SellerReviewSection sellerId={733} />} /></Routes></MemoryRouter>)
  await screen.findByText('관람객1')
  expect(screen.getByRole('link', { name: '판매자 리뷰 보기' })).toHaveAttribute('href', '/users/733/reviews')
})
it('평균 평점을 소수 한 자리로 보여 준다', async () => {
  const original = await reviewWorkspace.list(733)
  vi.spyOn(reviewWorkspace, 'list').mockResolvedValue({ ...original, reviewScore: 4.333333 })
  open(); expect(await screen.findByText(/평점 4\.3 \/ 5/)).toBeInTheDocument()
})
it('정수 평균도 소수 한 자리로 맞춘다', async () => {
  open(); expect(await screen.findByText(/평점 4\.0 \/ 5/)).toBeInTheDocument()
})
it('Encore Vibe가 무엇인지 보이는 한국어 보조문을 함께 둔다', async () => {
  open(); await screen.findByText('Encore Vibe 60 / 100')
  expect(screen.getByText(/판매자 평판 지수예요/)).toBeInTheDocument()
})
