import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import ProfileEditPage from './ProfileEditPage'

/**
 * 목업 모드(테스트 기본값)의 CHANGE 인증 흐름만 본다.
 * 발급 직후 화면이 다시 로딩으로 넘어가 코드가 사라지는 회귀를 잡는 것이 목적이다.
 */
describe('ProfileEditPage 휴대전화 인증', () => {
  it('발급한 코드를 화면에 유지한 채 인증까지 마친다', async () => {
    const user = userEvent.setup()
    render(<MemoryRouter><ProfileEditPage /></MemoryRouter>)

    await user.type(await screen.findByLabelText('휴대전화번호'), '01012345678')
    await user.click(screen.getByRole('button', { name: '인증 코드 받기' }))

    expect(await screen.findByText('GETIT 482913')).toBeInTheDocument()
    expect(screen.getByText('1666-3538로 아래 내용을 그대로 보내주세요.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '인증 확인' }))

    expect(await screen.findByText('휴대전화 인증이 완료되었습니다.')).toBeInTheDocument()
  })
})
