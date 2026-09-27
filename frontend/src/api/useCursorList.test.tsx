import { act, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import type { CursorLoader, CursorPage } from './useCursorList'
import { useCursorList } from './useCursorList'

type Item = { listingId: number; title: string }

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise
    reject = rejectPromise
  })
  return { promise, resolve, reject }
}

function page(listingId: number, title: string): CursorPage<Item> {
  return {
    items: [{ listingId, title }],
    pricedAt: `2026-09-23T00:00:0${listingId}Z`,
    nextCursor: null,
    hasNext: false,
  }
}

function Harness({ load, reloadKey }: { load: CursorLoader<Item>; reloadKey: number }) {
  const result = useCursorList(load, reloadKey)
  return <div>
    <p>{result.loading ? '로딩' : '완료'}</p>
    <button type="button" onClick={result.loadMore}>더 보기</button>
    {result.items.map((item) => <span key={item.listingId}>{item.title}</span>)}
  </div>
}

it('재조회 시 이전 요청을 취소하고 늦은 이전 응답을 무시한다', async () => {
  const first = deferred<CursorPage<Item>>()
  const second = deferred<CursorPage<Item>>()
  const signals: AbortSignal[] = []
  const load = vi.fn<CursorLoader<Item>>((_cursor, signal) => {
    signals.push(signal)
    return signals.length === 1 ? first.promise : second.promise
  })
  const view = render(<Harness load={load} reloadKey={0} />)

  expect(load).toHaveBeenCalledTimes(1)
  view.rerender(<Harness load={load} reloadKey={1} />)
  expect(load).toHaveBeenCalledTimes(2)
  expect(signals[0].aborted).toBe(true)

  await act(async () => second.resolve(page(2, '새 목록')))
  expect(await screen.findByText('새 목록')).toBeInTheDocument()

  // 실제 fetch는 abort되지만, 취소 신호를 따르지 않는 커스텀 로더도 상태를 되돌릴 수 없다.
  await act(async () => first.resolve(page(1, '이전 목록')))
  expect(screen.queryByText('이전 목록')).not.toBeInTheDocument()
  expect(screen.getByText('새 목록')).toBeInTheDocument()
})

it('화면이 사라질 때 진행 중인 더 보기 요청도 취소한다', async () => {
  const more = deferred<CursorPage<Item>>()
  const signals: AbortSignal[] = []
  const load = vi.fn<CursorLoader<Item>>((cursor, signal) => {
    signals.push(signal)
    return cursor
      ? more.promise
      : Promise.resolve({ ...page(1, '첫 목록'), nextCursor: 'next', hasNext: true })
  })
  const view = render(<Harness load={load} reloadKey={0} />)

  expect(await screen.findByText('첫 목록')).toBeInTheDocument()
  await act(async () => screen.getByRole('button', { name: '더 보기' }).click())
  expect(load).toHaveBeenCalledTimes(2)
  expect(signals[1].aborted).toBe(false)

  view.unmount()
  expect(signals[1].aborted).toBe(true)
})
