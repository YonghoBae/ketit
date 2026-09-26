import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Dispute } from '../api'
import * as workspace from '../features/disputes/workspace'
import DisputeDetailPage from './DisputeDetailPage'

const dispute: Dispute = {
  id: 88, orderId: 9107, reason: 'FALSE_ADJACENCY', description: '통로를 사이에 둔 좌석이었습니다.',
  status: 'OPEN', resolution: null, version: 0, createdAt: '2026-09-20T10:00:00+09:00',
  evidence: [{ id: 301, originalName: 'seat.jpg', mimeType: 'image/jpeg', size: 1024 }],
  order: { id: 9107, status: 'DISPUTED', version: 1 },
}

afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers() })

describe('문제 신고 상세', () => {
  it('증빙 다운로드 주소를 곧바로 해제하지 않는다', async () => {
    // 0ms 뒤 해제하면 click() 뒤에 다운로드를 시작하는 안드로이드 브라우저에서 받을 파일이 사라졌다.
    vi.spyOn(workspace, 'loadDispute').mockResolvedValue(dispute)
    vi.spyOn(workspace, 'loadEvidence').mockResolvedValue(new Blob(['x'], { type: 'image/jpeg' }))
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: vi.fn(() => 'blob:evidence') })
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    render(<MemoryRouter initialEntries={['/disputes/88']}><Routes><Route path="/disputes/:disputeId" element={<DisputeDetailPage />} /></Routes></MemoryRouter>)

    const button = await screen.findByRole('button', { name: '보호된 파일 받기' })
    vi.useFakeTimers()
    await act(async () => { fireEvent.click(button) })
    await act(async () => { await vi.advanceTimersByTimeAsync(0) })
    expect(click).toHaveBeenCalled()
    await act(async () => { await vi.advanceTimersByTimeAsync(1_000) })
    expect(URL.revokeObjectURL).not.toHaveBeenCalled()
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000) })
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:evidence')
  })
})
