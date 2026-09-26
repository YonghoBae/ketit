import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { MyDisputeItem } from '../../api'
import * as workspace from '../../features/disputes/workspace'
import DisputeListPage from './DisputeListPage'

const item = (id: number): MyDisputeItem => ({
  id, orderId: 900 + id, reason: 'TICKET_NOT_DELIVERED', status: 'OPEN', resolution: null, createdAt: '2026-09-20T10:00:00+09:00',
})

afterEach(() => vi.restoreAllMocks())

describe('분쟁 심사 내역', () => {
  it('첫 페이지를 그리고 더 보기로 다음 커서를 이어 붙인 뒤, 끝이면 버튼을 거둔다', async () => {
    const load = vi.spyOn(workspace, 'loadMyDisputes')
      .mockResolvedValueOnce({ items: [item(2), item(1)], nextCursor: 'c1', hasNext: true })
      .mockResolvedValueOnce({ items: [item(0)], nextCursor: null, hasNext: false })
    const user = userEvent.setup()
    render(<MemoryRouter><DisputeListPage /></MemoryRouter>)

    expect(await screen.findByText('주문 902 · 2026. 9. 20.')).toBeInTheDocument()
    expect(load).toHaveBeenNthCalledWith(1, 'preview-dispute')

    await user.click(screen.getByRole('button', { name: '분쟁 더 보기' }))
    expect(await screen.findByText('주문 900 · 2026. 9. 20.')).toBeInTheDocument()
    expect(load).toHaveBeenNthCalledWith(2, 'preview-dispute', 'c1')
    expect(screen.getAllByRole('listitem')).toHaveLength(3)
    expect(screen.queryByRole('button', { name: '분쟁 더 보기' })).not.toBeInTheDocument()
  })

  it('첫 조회가 실패하면 다시 시도로 처음부터 다시 받는다', async () => {
    const load = vi.spyOn(workspace, 'loadMyDisputes')
      .mockRejectedValueOnce(new Error('일시 오류'))
      .mockResolvedValueOnce({ items: [item(1)], nextCursor: null, hasNext: false })
    const user = userEvent.setup()
    render(<MemoryRouter><DisputeListPage /></MemoryRouter>)

    await user.click(await screen.findByRole('button', { name: '다시 시도' }))
    expect(await screen.findByText('주문 901 · 2026. 9. 20.')).toBeInTheDocument()
    expect(load).toHaveBeenCalledTimes(2)
    expect(load).toHaveBeenLastCalledWith('preview-dispute')
  })
})
