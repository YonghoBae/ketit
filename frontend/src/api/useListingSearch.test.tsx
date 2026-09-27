import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { catalogApi } from './catalog'
import { useListingSearch } from './useListingSearch'

function Harness() {
  const result = useListingSearch({ limit: 3 })
  return <div>
    <p>{result.loading ? '로딩' : result.error ? '실패' : '완료'}</p>
    <button type="button" onClick={result.retry}>다시 시도</button>
  </div>
}

afterEach(() => vi.restoreAllMocks())

it('조회 실패 후 같은 조건으로 다시 요청한다', async () => {
  const search = vi.spyOn(catalogApi, 'search')
    .mockRejectedValueOnce(new Error('조회 실패'))
    .mockResolvedValue({ items: [], nextCursor: null, hasNext: false, clearedSelections: [] })
  render(<Harness />)

  expect(await screen.findByText('실패')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: '다시 시도' }))
  await waitFor(() => expect(search).toHaveBeenCalledTimes(2))
  expect(await screen.findByText('완료')).toBeInTheDocument()
})

function MoreHarness() {
  const result = useListingSearch({ limit: 1 })
  return <div>
    <p>{result.loading ? '로딩' : `${result.items.length}건`}</p>
    {result.hasMore && <button type="button" onClick={result.loadMore}>더 보기</button>}
  </div>
}

// 캐시는 첫 페이지만 든다. 다시 들어오면 첫 페이지를 그린 채 뒤에서 다시 받으므로, 뒷 페이지까지
// 두면 재조회가 목록을 줄이거나 갱신되지 않은 가격을 계속 보여 주게 된다.
it('이어 받은 페이지는 캐시에 남기지 않고, 다시 들어오면 첫 페이지와 다음 커서로 시작한다', async () => {
  const listing = (listingId: number) => ({ listingId, performanceId: 7 }) as never
  const search = vi.spyOn(catalogApi, 'search').mockImplementation(async (filters) => (filters?.cursor === 'c1'
    ? { items: [listing(2)], nextCursor: null, hasNext: false, clearedSelections: [] }
    : { items: [listing(1)], nextCursor: 'c1', hasNext: true, clearedSelections: [] }))
  vi.spyOn(catalogApi, 'performance').mockResolvedValue({ id: 7 } as never)
  const first = render(<MoreHarness />)

  await userEvent.click(await screen.findByRole('button', { name: '더 보기' }))
  expect(await screen.findByText('2건')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: '더 보기' })).not.toBeInTheDocument()
  first.unmount()

  render(<MoreHarness />)
  expect(screen.getByText('1건')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: '더 보기' })).toBeInTheDocument()
  await waitFor(() => expect(search).toHaveBeenCalledTimes(3))
})
