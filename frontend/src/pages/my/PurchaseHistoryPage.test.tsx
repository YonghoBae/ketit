import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { StoreProvider } from '../../data/store'
import PurchaseHistoryPage from './PurchaseHistoryPage'

/**
 * 자동구매 목록은 이제 하단 탭(등록 폼이 된 `/agents`)이 아니라 구매 관리 안의 탭이다
 * — `ApiAgentListPage`를 `가격제안` 탭이 `OffersPage`를 얹는 것과 같은 방식으로 얹는다.
 */
describe('PurchaseHistoryPage', () => {
  it('구매 관리에 자동구매 탭이 있다', async () => {
    render(
      <StoreProvider>
        <MemoryRouter initialEntries={['/my/purchases?tab=agents']}>
          <PurchaseHistoryPage />
        </MemoryRouter>
      </StoreProvider>,
    )
    expect(await screen.findByRole('button', { name: /자동구매/ })).toBeInTheDocument()
  })
})
