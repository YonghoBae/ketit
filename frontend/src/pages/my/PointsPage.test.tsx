import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, expect, it, vi } from 'vitest'
import { ApiError } from '../../api/client'
import { createPointsPreview, pointsWorkspace } from '../../features/points/workspace'
import PointsPage from './PointsPage'

const auth = vi.hoisted(() => ({ token: 'owner' as string | null }))
vi.mock('../../auth/AuthProvider', () => ({ useAuth: () => auth }))
beforeEach(() => { vi.restoreAllMocks(); auth.token = 'owner'; Object.assign(pointsWorkspace, createPointsPreview()) })
const view = () => <MemoryRouter><PointsPage /></MemoryRouter>
it('shows the server balance, signed types, cursor pages and keyboard navigation', async () => {
  vi.spyOn(pointsWorkspace, 'balance').mockResolvedValue(1234)
  const list = vi.spyOn(pointsWorkspace, 'list')
  render(view())
  expect(await screen.findByText('1,234 P')).toBeInTheDocument()
  expect(screen.getAllByText('구매 사용').length).toBeGreaterThan(0)
  expect(screen.getAllByText('-5,000 P').length).toBeGreaterThan(0)
  expect(screen.getAllByText('환불 사용분 복원').length).toBeGreaterThan(0)
  const next = screen.getByRole('button', { name: '다음 페이지' })
  next.focus(); await userEvent.keyboard('{Enter}')
  await waitFor(() => expect(list).toHaveBeenLastCalledWith('owner', 'preview-next'))
  await waitFor(() => expect(screen.getByRole('button', { name: '이전 페이지' })).toBeEnabled())
  expect(screen.getByRole('button', { name: '다음 페이지' })).toBeDisabled()
  await userEvent.click(screen.getByRole('button', { name: '이전 페이지' }))
  await waitFor(() => expect(list).toHaveBeenLastCalledWith('owner', undefined))
  expect(screen.queryByRole('button', { name: /충전|출금/ })).not.toBeInTheDocument()
})
it('keeps zero balance distinct from loading and empty history', async () => {
  vi.spyOn(pointsWorkspace, 'balance').mockResolvedValue(0)
  vi.spyOn(pointsWorkspace, 'list').mockResolvedValue({ items: [], hasNext: false, nextCursor: null })
  render(view()); expect(await screen.findByText('0 P')).toBeInTheDocument()
  expect(screen.getByText('포인트 내역이 없습니다.')).toBeInTheDocument()
})
it.each([401, 403, 500])('hides existing private data on refresh error %s', async status => {
  const balance = vi.spyOn(pointsWorkspace, 'balance')
  render(view()); await screen.findByText('70,000 P')
  balance.mockRejectedValue(new ApiError(status, status === 401 ? 'UNAUTHENTICATED' : 'FORBIDDEN', '실패'))
  await userEvent.click(screen.getByRole('button', { name: '새로고침' }))
  await screen.findByRole('alert')
  expect(screen.queryByText('70,000 P')).not.toBeInTheDocument()
  expect(screen.queryByText('구매 사용')).not.toBeInTheDocument()
  if (status === 401) expect(screen.getByRole('link', { name: '다시 로그인' })).toHaveAttribute('href', '/login')
})
it('does not call private endpoints without authentication', async () => {
  auth.token = null
  const list = vi.spyOn(pointsWorkspace, 'list')
  render(view()); await screen.findByRole('link', { name: '다시 로그인' })
  expect(list).not.toHaveBeenCalled()
})
it('resets the cursor and refetches both resources when returning after payment or cancellation', async () => {
  const balance = vi.spyOn(pointsWorkspace, 'balance')
  const list = vi.spyOn(pointsWorkspace, 'list')
  render(view()); await screen.findByText('70,000 P')
  await userEvent.click(screen.getByRole('button', { name: '다음 페이지' }))
  await waitFor(() => expect(list).toHaveBeenLastCalledWith('owner', 'preview-next'))
  balance.mockResolvedValue(90000)
  fireEvent(window, new Event('focus'))
  expect(await screen.findByText('90,000 P')).toBeInTheDocument()
  expect(list).toHaveBeenLastCalledWith('owner', undefined)
  expect(screen.getByRole('status')).toHaveTextContent('1페이지')
})
it('discards the old account response after the token changes', async () => {
  let finish!: (value: number) => void
  vi.spyOn(pointsWorkspace, 'balance').mockImplementationOnce(() => new Promise(resolve => { finish = resolve })).mockResolvedValue(22)
  const { rerender } = render(view())
  await waitFor(() => expect(finish).toBeDefined())
  auth.token = 'other-owner'; rerender(view())
  expect(await screen.findByText('22 P')).toBeInTheDocument()
  await act(async () => finish(88888))
  expect(screen.queryByText('88,888 P')).not.toBeInTheDocument()
})
it('recovers a rejected cursor by starting again at the first page', async () => {
  const list = vi.spyOn(pointsWorkspace, 'list')
  render(view()); await screen.findByText('70,000 P')
  list.mockRejectedValueOnce(new ApiError(400, 'MALFORMED_REQUEST', '잘못된 커서'))
  await userEvent.click(screen.getByRole('button', { name: '다음 페이지' }))
  await userEvent.click(await screen.findByRole('button', { name: '첫 페이지부터 다시 조회' }))
  await screen.findByText('70,000 P')
  expect(list).toHaveBeenLastCalledWith('owner', undefined)
})
