import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { createAdminPreview } from './preview'
import RelatedUser from './RelatedUser'

it('회원 평점을 숫자와 별로 보여 주고 Encore Vibe는 그리지 않는다', async () => {
  render(<RelatedUser api={createAdminPreview().api} token="t" id={4021} title="구매자" />)
  expect(await screen.findByRole('img', { name: '5점 만점에 4.5점' })).toBeInTheDocument()
  expect(screen.getByText('4.5')).toBeInTheDocument(); expect(screen.queryByText(/Vibe/)).not.toBeInTheDocument()
})
