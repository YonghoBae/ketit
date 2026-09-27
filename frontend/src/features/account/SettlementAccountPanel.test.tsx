import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, tradeApi, type LinkedAccount } from '../../api'
import SettlementAccountPanel from './SettlementAccountPanel'

vi.mock('../../config/runtime', () => ({ USE_MOCK_API: false }))

const verified: LinkedAccount = { id: 12, bankCode: '001', maskedAccountNo: '001617******8792', holderName: '기존 예금주', verified: true, verifiedAt: '2026-09-01T10:00:00+09:00', purpose: ['SETTLEMENT'] }
const pending: LinkedAccount = { id: 15, bankCode: '088', maskedAccountNo: '088201******4413', holderName: '조회 예금주', verified: false, verifiedAt: null, purpose: ['SETTLEMENT'] }

async function fillAccount(user: ReturnType<typeof userEvent.setup>) {
  await user.selectOptions(screen.getByLabelText('은행'), '088')
  await user.type(screen.getByLabelText('계좌번호'), '0882011234564413')
  await user.type(screen.getByLabelText('예금주명'), '입력 예금주')
}

function renderPanel(path = '/my/accounts') {
  return render(<MemoryRouter initialEntries={[path]}><SettlementAccountPanel token="access-token" /></MemoryRouter>)
}

afterEach(() => vi.restoreAllMocks())

describe('SettlementAccountPanel', () => {
  it('loads the fixed verified and pending account state', async () => {
    vi.spyOn(tradeApi, 'linkedAccounts').mockResolvedValue({ verified, pending })
    renderPanel()

    expect(await screen.findByText('기존 예금주')).toBeInTheDocument()
    expect(screen.getByText('조회 예금주')).toBeInTheDocument()
    expect(screen.getByText(/기존 계좌 유지/)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: '판매 등록하기' })).not.toBeInTheDocument()
  })

  it('keeps the verified account until the new account code succeeds', async () => {
    vi.spyOn(tradeApi, 'linkedAccounts').mockResolvedValue({ verified, pending: null })
    const create = vi.spyOn(tradeApi, 'createLinkedAccount').mockResolvedValue(pending)
    const verify = vi.spyOn(tradeApi, 'verifyLinkedAccount').mockResolvedValue({ ...pending, verified: true, verifiedAt: '2026-09-03T11:00:00+09:00' })
    const user = userEvent.setup()
    renderPanel()
    await screen.findByText('기존 예금주')

    await user.click(screen.getByRole('button', { name: '정산 계좌 교체' }))
    await fillAccount(user)
    await user.click(screen.getByRole('button', { name: '1원 보내기' }))
    expect(create).toHaveBeenCalledWith('access-token', { bankCode: '088', accountNo: '0882011234564413', holderName: '입력 예금주' }, expect.any(String))
    expect(screen.getByText('기존 예금주')).toBeInTheDocument()
    expect(screen.getByText('조회 예금주')).toBeInTheDocument()

    await user.type(screen.getByLabelText('1원 인증 코드'), '7412')
    await user.click(screen.getByRole('button', { name: '계좌 인증 완료' }))
    expect(verify).toHaveBeenCalledWith('access-token', 15, '7412', expect.any(String))
    expect(screen.queryByText('기존 예금주')).not.toBeInTheDocument()
    expect(screen.getByText(/이제 매물을 등록할 수 있습니다/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '판매 등록하기' })).toHaveAttribute('href', '/sell')
  })

  it('returns to the sell flow after verification when entered from the sell prerequisites', async () => {
    vi.spyOn(tradeApi, 'linkedAccounts').mockResolvedValue({ verified: null, pending })
    vi.spyOn(tradeApi, 'verifyLinkedAccount').mockResolvedValue({ ...pending, verified: true, verifiedAt: '2026-09-03T11:00:00+09:00' })
    const user = userEvent.setup()
    renderPanel('/my/accounts?from=sell')
    await screen.findByText('조회 예금주')
    expect(screen.queryByRole('link', { name: '판매 등록 계속하기' })).not.toBeInTheDocument()

    await user.type(screen.getByLabelText('1원 인증 코드'), '7412')
    await user.click(screen.getByRole('button', { name: '계좌 인증 완료' }))

    expect(await screen.findByRole('link', { name: '판매 등록 계속하기' })).toHaveAttribute('href', '/sell')
  })

  it('lists banks in 가나다 order by their Korean name and says unlisted banks are unsupported', async () => {
    vi.spyOn(tradeApi, 'linkedAccounts').mockResolvedValue({ verified: null, pending: null })
    const user = userEvent.setup()
    renderPanel()
    await user.click(await screen.findByRole('button', { name: '정산 계좌 연결' }))

    const select = screen.getByLabelText('은행')
    const names = within(select).getAllByRole('option').slice(1).map((option) => option.textContent ?? '')
    const readAs = (name: string) => name.replace(/^[A-Z]+/, '')
    expect(names).toEqual([...names].sort((a, b) => readAs(a).localeCompare(readAs(b), 'ko')))
    // 교육용 금융망의 개인 데모 계좌가 001에 열리므로 남긴다.
    expect(names).toContain('한국은행')
    expect(select).toHaveAccessibleDescription('목록에 없는 은행은 아직 지원하지 않아요')
  })

  it('reuses the idempotency key while an unknown connection result is retried', async () => {
    vi.spyOn(tradeApi, 'linkedAccounts').mockResolvedValue({ verified: null, pending: null })
    const create = vi.spyOn(tradeApi, 'createLinkedAccount')
      .mockRejectedValueOnce(new ApiError(503, 'PROVIDER_RESULT_UNKNOWN', 'unknown'))
      .mockResolvedValueOnce(pending)
    const user = userEvent.setup()
    renderPanel()
    await screen.findByText('인증된 정산 계좌가 없습니다')
    await user.click(screen.getByRole('button', { name: '정산 계좌 연결' }))
    await fillAccount(user)
    await user.click(screen.getByRole('button', { name: '1원 보내기' }))
    await user.click(screen.getByRole('button', { name: '같은 요청 다시 확인' }))

    expect(create).toHaveBeenCalledTimes(2)
    expect(create.mock.calls[0][2]).toBe(create.mock.calls[1][2])
    expect(screen.getByText('조회 예금주')).toBeInTheDocument()
  })

  it.each([
    ['ACCOUNT_AUTH_EXPIRED', '인증 시간이 만료되었습니다'],
    ['AUTH_CODE_MISMATCH', '일치하지 않습니다'],
  ])('does not assume verification success for %s', async (code, message) => {
    vi.spyOn(tradeApi, 'linkedAccounts').mockResolvedValue({ verified, pending })
    vi.spyOn(tradeApi, 'verifyLinkedAccount').mockRejectedValue(new ApiError(code === 'AUTH_CODE_MISMATCH' ? 422 : 409, code, 'failed'))
    const user = userEvent.setup()
    renderPanel()
    const pendingCard = (await screen.findByText('조회 예금주')).closest('div.grid') as HTMLElement
    await user.type(within(pendingCard).getByLabelText('1원 인증 코드'), '0000')
    await user.click(within(pendingCard).getByRole('button', { name: '계좌 인증 완료' }))

    expect(screen.getByRole('alert')).toHaveTextContent(message)
    expect(screen.getByText('기존 예금주')).toBeInTheDocument()
    expect(screen.getByText('조회 예금주')).toBeInTheDocument()
  })
})
