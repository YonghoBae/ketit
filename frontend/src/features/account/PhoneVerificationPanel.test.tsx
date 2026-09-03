import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, accountApi } from '../../api'
import PhoneVerificationPanel from './PhoneVerificationPanel'

const futureExpiry = () => new Date(Date.now() + 180_000).toISOString()

afterEach(() => vi.restoreAllMocks())

describe('PhoneVerificationPanel', () => {
  it('requests a code, verifies it and refreshes the profile', async () => {
    const request = vi.spyOn(accountApi, 'requestPhoneVerification').mockResolvedValue({
      id: 88,
      phoneNumber: '01012345678',
      expiresAt: futureExpiry(),
      remainingAttempts: 5,
    })
    vi.spyOn(accountApi, 'verifyPhone').mockResolvedValue({
      phoneNumber: '01012345678',
      phoneVerified: true,
      phoneVerifiedAt: new Date().toISOString(),
    })
    const onVerified = vi.fn().mockResolvedValue(undefined)
    const user = userEvent.setup()
    render(<PhoneVerificationPanel token="access-token" verifiedPhoneNumber={null} onVerified={onVerified} />)

    await user.type(screen.getByLabelText('휴대전화번호'), '010-1234-5678')
    await user.click(screen.getByRole('button', { name: '인증 코드 받기' }))

    expect(request).toHaveBeenCalledWith('access-token', '01012345678')
    expect(screen.getByText('남은 시도', { exact: false })).toHaveTextContent('5회')
    await user.type(screen.getByLabelText('인증 코드'), '402917')
    await user.click(screen.getByRole('button', { name: '인증 완료하기' }))

    expect(accountApi.verifyPhone).toHaveBeenCalledWith('access-token', 88, '402917')
    expect(onVerified).toHaveBeenCalledOnce()
    expect(screen.getByText('휴대전화 인증이 완료되었습니다.')).toBeInTheDocument()
    expect(screen.getByText(/010-••••-5678/)).toBeInTheDocument()
  })

  it('keeps the existing verified number while a replacement code is pending', async () => {
    vi.spyOn(accountApi, 'requestPhoneVerification').mockResolvedValue({
      id: 89,
      phoneNumber: '01099998888',
      expiresAt: futureExpiry(),
      remainingAttempts: 5,
    })
    const user = userEvent.setup()
    render(<PhoneVerificationPanel token="token" verifiedPhoneNumber="01012345678" onVerified={vi.fn()} />)

    await user.type(screen.getByLabelText('새 휴대전화번호'), '01099998888')
    await user.click(screen.getByRole('button', { name: '인증 코드 받기' }))

    expect(screen.getByText(/인증 완료 010-••••-5678/)).toBeInTheDocument()
    expect(screen.queryByText(/인증 완료 010-••••-8888/)).not.toBeInTheDocument()
  })

  it('shows duplicate-number and mismatch errors without claiming success', async () => {
    vi.spyOn(accountApi, 'requestPhoneVerification')
      .mockRejectedValueOnce(new ApiError(409, 'PHONE_NUMBER_TAKEN', 'taken'))
      .mockResolvedValueOnce({ id: 90, phoneNumber: '01011112222', expiresAt: futureExpiry(), remainingAttempts: 5 })
    vi.spyOn(accountApi, 'verifyPhone').mockRejectedValue(new ApiError(422, 'PHONE_CODE_MISMATCH', 'mismatch'))
    const user = userEvent.setup()
    render(<PhoneVerificationPanel token="token" verifiedPhoneNumber={null} onVerified={vi.fn()} />)

    const phone = screen.getByLabelText('휴대전화번호')
    await user.type(phone, '01011112222')
    await user.click(screen.getByRole('button', { name: '인증 코드 받기' }))
    expect(screen.getByRole('alert')).toHaveTextContent('이미 인증한 번호')

    await user.click(screen.getByRole('button', { name: '인증 코드 받기' }))
    await user.type(screen.getByLabelText('인증 코드'), '000000')
    await user.click(screen.getByRole('button', { name: '인증 완료하기' }))
    expect(screen.getByRole('alert')).toHaveTextContent('일치하지 않습니다')
    expect(screen.getByText('남은 시도', { exact: false })).toHaveTextContent('4회')
    expect(screen.queryByText('휴대전화 인증이 완료되었습니다.')).not.toBeInTheDocument()
  })

  it('rejects invalid phone and code formats before sending them', async () => {
    const request = vi.spyOn(accountApi, 'requestPhoneVerification').mockResolvedValue({
      id: 91, phoneNumber: '01012345678', expiresAt: futureExpiry(), remainingAttempts: 5,
    })
    const verify = vi.spyOn(accountApi, 'verifyPhone')
    const user = userEvent.setup()
    render(<PhoneVerificationPanel token="token" verifiedPhoneNumber={null} onVerified={vi.fn()} />)

    await user.type(screen.getByLabelText('휴대전화번호'), '01012')
    await user.click(screen.getByRole('button', { name: '인증 코드 받기' }))
    expect(screen.getByRole('alert')).toHaveTextContent('10~11자')
    expect(request).not.toHaveBeenCalled()

    await user.clear(screen.getByLabelText('휴대전화번호'))
    await user.type(screen.getByLabelText('휴대전화번호'), '01012345678')
    await user.click(screen.getByRole('button', { name: '인증 코드 받기' }))
    await user.type(screen.getByLabelText('인증 코드'), '123')
    await user.click(screen.getByRole('button', { name: '인증 완료하기' }))
    expect(screen.getByRole('alert')).toHaveTextContent('숫자 6자리')
    expect(verify).not.toHaveBeenCalled()
  })

  it.each([
    ['PHONE_CODE_EXPIRED', '인증 시간이 만료되었습니다'],
    ['PHONE_CODE_DISCARDED', '더 이상 사용할 수 없습니다'],
  ])('guides the user to request a new code for %s', async (errorCode, expectedMessage) => {
    vi.spyOn(accountApi, 'requestPhoneVerification').mockResolvedValue({
      id: 92, phoneNumber: '01012345678', expiresAt: futureExpiry(), remainingAttempts: 5,
    })
    vi.spyOn(accountApi, 'verifyPhone').mockRejectedValue(new ApiError(409, errorCode, 'failed'))
    const user = userEvent.setup()
    render(<PhoneVerificationPanel token="token" verifiedPhoneNumber={null} onVerified={vi.fn()} />)

    await user.type(screen.getByLabelText('휴대전화번호'), '01012345678')
    await user.click(screen.getByRole('button', { name: '인증 코드 받기' }))
    await user.type(screen.getByLabelText('인증 코드'), '123456')
    await user.click(screen.getByRole('button', { name: '인증 완료하기' }))

    expect(screen.getByRole('alert')).toHaveTextContent(expectedMessage)
  })
})
