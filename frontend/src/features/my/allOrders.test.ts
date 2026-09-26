import { describe, expect, it, vi } from 'vitest'
import type { BuyerOrderItem } from '../../api'
import { loadAllOrders } from './allOrders'

const order = (id: number) => ({ id }) as BuyerOrderItem

describe('loadAllOrders', () => {
  it('한 페이지에서 멈추지 않고 커서 끝까지 이어 받는다', async () => {
    // 예전에는 limit 100 한 번만 받아 101번째 주문부터 구매 관리 어느 탭에도 없었다.
    const load = vi.fn()
      .mockResolvedValueOnce({ items: [order(1), order(2)], nextCursor: 'c2', hasNext: true })
      .mockResolvedValueOnce({ items: [order(2), order(3)], nextCursor: 'c3', hasNext: true })
      .mockResolvedValueOnce({ items: [order(4)], nextCursor: null, hasNext: false })
    expect((await loadAllOrders(load)).map((item) => item.id)).toEqual([1, 2, 3, 4])
    expect(load.mock.calls.map(([cursor]) => cursor)).toEqual([undefined, 'c2', 'c3'])
  })

  it('같은 커서가 다시 오면 멈춘다', async () => {
    const load = vi.fn().mockResolvedValue({ items: [order(1)], nextCursor: 'same', hasNext: true })
    expect(await loadAllOrders(load)).toHaveLength(1)
    expect(load).toHaveBeenCalledTimes(2)
  })

  it('중간 페이지가 실패하면 실패로 돌려준다', async () => {
    // 일부만 그리면 뒤쪽 주문이 없는 것처럼 보인다 — 화면이 오류와 재시도를 띄운다.
    const load = vi.fn()
      .mockResolvedValueOnce({ items: [order(1)], nextCursor: 'c2', hasNext: true })
      .mockRejectedValueOnce(new Error('일시 오류'))
    await expect(loadAllOrders(load)).rejects.toThrow('일시 오류')
  })
})
