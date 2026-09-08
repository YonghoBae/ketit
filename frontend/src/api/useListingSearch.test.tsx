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
