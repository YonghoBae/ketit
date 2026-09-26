import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Link, MemoryRouter, Route, Routes } from 'react-router'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../api/client'
import type { PublicProfile, ViolationPage } from '../../api/profiles'
import { createPreviewProfiles, profileWorkspace } from '../../features/profile/workspace'
import MyHomePage from './MyHomePage'
import ProfileEditPage from './ProfileEditPage'
import MyViolationsPage from './MyViolationsPage'
import PublicProfilePage from '../PublicProfilePage'

beforeAll(() => {
  // jsdom에는 없다. 목업 업로드가 이걸로 미리보기 주소를 만든다.
  Object.defineProperty(URL, 'createObjectURL', { value: () => 'blob:preview', writable: true })
})
beforeEach(() => { vi.restoreAllMocks(); Object.assign(profileWorkspace, createPreviewProfiles()) })
function renderAt(path = '/my/profile') {
  return render(<MemoryRouter initialEntries={[path]}><Link to="/users/734">다른 판매자</Link><Routes>
    <Route path="/my" element={<MyHomePage />} /><Route path="/my/profile" element={<ProfileEditPage />} />
    <Route path="/users/:userId" element={<PublicProfilePage />} /><Route path="/users/:userId/reviews" element={<PublicProfilePage />} />
    <Route path="/my/violations" element={<MyViolationsPage />} />
  </Routes></MemoryRouter>)
}
async function enterNickname(name: string) {
  const user = userEvent.setup()
  const input = await screen.findByLabelText('닉네임')
  await user.clear(input); await user.type(input, name)
  return user
}
describe('own profile editing', () => {
  it('links signed-in users to password change from the account menu', async () => {
    renderAt('/my')

    expect(await screen.findByRole('link', { name: /비밀번호 변경/ })).toHaveAttribute('href', '/password-reset?mode=change')
  })

  it('uses keyboard submission and persists only nickname with the current version', async () => {
    const update = vi.spyOn(profileWorkspace, 'updateMe')
    renderAt()
    const user = await enterNickname('새닉네임')
    await user.keyboard('{Enter}')
    expect(await screen.findByText('닉네임을 저장했습니다.')).toBeInTheDocument()
    expect(update).toHaveBeenCalledWith('preview-profile', { nickname: '새닉네임', version: 0 })
    expect((await profileWorkspace.me('preview')).nickname).toBe('새닉네임')
    expect(screen.getByLabelText('이메일')).toHaveAttribute('readonly')
    expect(screen.getByRole('button', { name: '인증 코드 받기' })).toBeInTheDocument()
    expect(document.querySelector('form form')).toBeNull()
    expect(screen.queryByRole('button', { name: /PASS|사진/ })).not.toBeInTheDocument()
    await user.clear(screen.getByLabelText('닉네임')); await user.type(screen.getByLabelText('닉네임'), '다음닉네임{Enter}')
    await waitFor(() => expect(update).toHaveBeenLastCalledWith('preview-profile', { nickname: '다음닉네임', version: 1 }))
  })
  it('prevents duplicate submissions while saving', async () => {
    const update = vi.spyOn(profileWorkspace, 'updateMe').mockImplementation(() => new Promise(() => {}))
    renderAt(); const user = await enterNickname('변경')
    await user.keyboard('{Enter}{Enter}')
    expect(update).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: '닉네임 저장' })).toBeDisabled()
  })
  it('requires a fresh version after conflict instead of retrying an old PATCH', async () => {
    const update = vi.spyOn(profileWorkspace, 'updateMe').mockRejectedValueOnce(new ApiError(409, 'VERSION_CONFLICT', '충돌'))
    renderAt(); const user = await enterNickname('변경')
    await user.keyboard('{Enter}')
    expect(await screen.findByRole('alert')).toHaveTextContent('최신 내용을 다시 불러와주세요')
    expect(screen.getByRole('button', { name: '닉네임 저장' })).toBeDisabled()
    const latest = { ...await profileWorkspace.me('preview'), nickname: '다른창수정', version: 4 }
    vi.spyOn(profileWorkspace, 'me').mockResolvedValue(latest)
    await user.click(screen.getByRole('button', { name: '최신 정보로 다시 시작' }))
    expect(await screen.findByLabelText('닉네임')).toHaveValue('다른창수정')
    expect(update).toHaveBeenCalledTimes(1)
    await user.clear(screen.getByLabelText('닉네임')); await user.type(screen.getByLabelText('닉네임'), '재수정{Enter}')
    await waitFor(() => expect(update).toHaveBeenLastCalledWith('preview-profile', { nickname: '재수정', version: 4 }))
  })
  it('allows correction after a duplicate nickname error', async () => {
    renderAt(); const user = await enterNickname('다른판매자'); await user.keyboard('{Enter}')
    expect(await screen.findByRole('alert')).toHaveTextContent('이미 사용 중')
    expect(screen.getByLabelText('닉네임')).toHaveAttribute('aria-invalid', 'true')
    await user.clear(screen.getByLabelText('닉네임')); await user.type(screen.getByLabelText('닉네임'), '고유닉네임{Enter}')
    expect(await screen.findByText('닉네임을 저장했습니다.')).toBeInTheDocument()
  })
  it('rejects empty and overlong nicknames without a request', async () => {
    const update = vi.spyOn(profileWorkspace, 'updateMe')
    renderAt(); const user = userEvent.setup(); const input = await screen.findByLabelText('닉네임')
    await user.clear(input); await user.click(screen.getByRole('button', { name: '닉네임 저장' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('1~30자')
    // 31자째는 아예 쳐지지 않는다 — 서버 @Size(max=30)와 같은 UTF-16 기준이다.
    await user.type(input, '가'.repeat(31))
    expect((input as HTMLInputElement).value).toHaveLength(30)
    expect(update).not.toHaveBeenCalled()
  })
  it.each([401, 403])('hides private form data on a %s save response', async status => {
    vi.spyOn(profileWorkspace, 'updateMe').mockRejectedValue(new ApiError(status, status === 401 ? 'UNAUTHENTICATED' : 'FORBIDDEN', '실패'))
    renderAt(); const user = await enterNickname('변경'); await user.keyboard('{Enter}')
    await screen.findByRole('alert')
    expect(screen.queryByDisplayValue('preview@example.com')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('닉네임')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '인증 코드 받기' })).not.toBeInTheDocument()
  })
  it('locks an uncertain network write until profile reload', async () => {
    vi.spyOn(profileWorkspace, 'updateMe').mockRejectedValue(new ApiError(0, 'NETWORK_ERROR', '실패'))
    renderAt(); const user = await enterNickname('변경'); await user.keyboard('{Enter}')
    expect(await screen.findByRole('alert')).toHaveTextContent('서버에 연결할 수 없습니다')
    expect(screen.getByRole('button', { name: '닉네임 저장' })).toBeDisabled()
  })
})
describe('profile read and privacy', () => {
  it('renders public server scores and status without requesting own profile or sanctions', async () => {
    const me = vi.spyOn(profileWorkspace, 'me'); const violations = vi.spyOn(profileWorkspace, 'violations')
    vi.spyOn(profileWorkspace, 'publicProfile').mockResolvedValue({ id: 734, nickname: '공개판매자', reviewScore: 0, encoreVibeScore: 9, sellerStatus: 'PERMANENTLY_SUSPENDED', sellerCancelledOrderCount: 7, profileImageUrl: null, email: 'secret@example.com', phoneNumber: '01012345678', pointBalance: 9999 } as PublicProfile)
    renderAt('/users/734')
    await screen.findByText('공개판매자')
    expect(screen.getByText('0.0')).toBeInTheDocument(); expect(screen.getByText('영구 판매 정지')).toBeInTheDocument()
    expect(screen.getByRole('meter', { name: 'Encore Vibe' })).toHaveAttribute('aria-valuenow', '9')
    expect(screen.getAllByText('조용한 객석').length).toBeGreaterThan(0)
    expect(document.body).not.toHaveTextContent(/secret@example.com|01012345678|9999/)
    expect(me).not.toHaveBeenCalled(); expect(violations).not.toHaveBeenCalled()
  })
  it('ignores stale responses after navigating to another seller', async () => {
    let resolve!: (value: PublicProfile) => void
    vi.spyOn(profileWorkspace, 'publicProfile').mockImplementationOnce(() => new Promise(done => { resolve = done })).mockResolvedValueOnce({ id: 734, nickname: '다음판매자', reviewScore: null, encoreVibeScore: 50, sellerStatus: 'ACTIVE', sellerCancelledOrderCount: 0, profileImageUrl: null })
    renderAt('/users/733'); await waitFor(() => expect(resolve).toBeDefined())
    await userEvent.click(screen.getByRole('link', { name: '다른 판매자' })); await screen.findByText('다음판매자')
    await act(async () => resolve({ id: 733, nickname: '이전판매자', reviewScore: 5, encoreVibeScore: 80, sellerStatus: 'ACTIVE', sellerCancelledOrderCount: 0, profileImageUrl: null }))
    expect(screen.queryByText('이전판매자')).not.toBeInTheDocument()
  })
  it.each(['bad', '0', '999'])('shows a not-found state for %s', async id => {
    renderAt(`/users/${id}`); expect(await screen.findByRole('alert')).toHaveTextContent('프로필을 찾을 수 없습니다')
  })
  it.each([401, 403, 500])('shows own-profile error %s without placeholder private information', async status => {
    vi.spyOn(profileWorkspace, 'me').mockRejectedValue(new ApiError(status, status === 401 ? 'UNAUTHENTICATED' : 'FORBIDDEN', '실패'))
    renderAt('/my'); await screen.findByRole('alert')
    expect(screen.queryByText('preview@example.com')).not.toBeInTheDocument()
    if (status === 401) expect(screen.getByRole('link', { name: '다시 로그인' })).toHaveAttribute('href', '/login')
  })
  it('keeps the menu and logout on /my when the own profile fails to load', async () => {
    const me = vi.spyOn(profileWorkspace, 'me').mockRejectedValueOnce(new ApiError(500, 'INTERNAL_ERROR', '실패'))
    renderAt('/my'); await screen.findByRole('alert')

    expect(screen.queryByRole('region', { name: '내 프로필 요약' })).not.toBeInTheDocument()
    const menu = screen.getByRole('navigation', { name: '마이페이지 메뉴' })
    for (const [name, href] of [['등록 카드', '/my/payments'], ['정산 계좌', '/my/accounts'], ['고객센터', '/my/support']])
      expect(within(menu).getByRole('link', { name: new RegExp(name) })).toHaveAttribute('href', href)
    expect(screen.getByRole('link', { name: /구매 관리/ })).toHaveAttribute('href', '/my/purchases')
    expect(screen.getByRole('button', { name: '로그아웃' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: '다시 불러오기' }))
    expect(await screen.findByRole('region', { name: '내 프로필 요약' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(me).toHaveBeenCalledTimes(2)
  })
  it('keeps the server suspension status even when its expiry is past', async () => {
    const own = await profileWorkspace.me('preview')
    vi.spyOn(profileWorkspace, 'me').mockResolvedValue({ ...own, sellerStatus: 'TEMPORARILY_SUSPENDED', sellSuspendedUntil: '2020-01-01T00:00:00Z', reactivationPendingListingCount: 2 })
    renderAt('/my'); expect(await screen.findByText('일시 판매 정지')).toBeInTheDocument()
    expect(screen.getByText(/다시 활성화할 매물이 2개/)).toBeInTheDocument()
  })
  it('loads actual reviews inside the public profile', async () => {
    renderAt('/users/734')
    expect(await screen.findByText('첫 거래 리뷰를 기다리고 있어요.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '받은 리뷰 0개' })).toBeInTheDocument()
    // 첫 페이지에 다음도 없으면 눌리지 않는 페이지 이동을 그리지 않는다.
    expect(screen.queryByRole('navigation', { name: '리뷰 페이지' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: '판매자 리뷰 보기' })).not.toBeInTheDocument()
    expect(screen.queryByText('판매자 리뷰 목록은 준비 중입니다.')).not.toBeInTheDocument()
  })
  it('shows nickname, rating and Vibe once each with the audience tier', async () => {
    vi.spyOn(profileWorkspace, 'publicProfile').mockResolvedValue({ id: 733, nickname: '한번판매자', reviewScore: 4.333333, encoreVibeScore: 50, sellerStatus: 'ACTIVE', sellerCancelledOrderCount: 1, profileImageUrl: null })
    renderAt('/users/733')
    await screen.findByRole('heading', { name: /^받은 리뷰 \d+개$/ })
    expect(screen.getAllByText('한번판매자')).toHaveLength(1)
    expect(screen.queryByText(/님의 거래 리뷰/)).not.toBeInTheDocument()
    expect(screen.getAllByText('4.3')).toHaveLength(1)
    expect(screen.getAllByRole('meter')).toHaveLength(1)
    expect(screen.getByRole('meter', { name: 'Encore Vibe' })).toHaveAttribute('aria-valuetext', '50점, 박수')
    expect(screen.getAllByText('박수').length).toBeGreaterThan(0)
    expect(screen.getByText('판매 가능')).toBeInTheDocument(); expect(screen.getByText('1건')).toBeInTheDocument()
    expect(screen.getByText(/모든 판매자는 50에서 시작해요/)).toBeInTheDocument()
    expect(screen.queryByText(/서로 다른 지표/)).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: '판매자 리뷰 보기' })).not.toBeInTheDocument()
  })
})
describe('own violations', () => {
  it('derives the owner id from /me and handles an empty list', async () => {
    const violations = vi.spyOn(profileWorkspace, 'violations')
    renderAt('/my/violations'); expect(await screen.findByText('판매 제재 이력이 없습니다.')).toBeInTheDocument()
    expect(violations).toHaveBeenCalledWith('preview-profile', 4021)
  })
  it('paginates without duplicating rows and clears them after permission loss', async () => {
    const item = { id: 3, type: 'FALSE_ADJACENCY' as const, sequenceNo: 3, disputeId: 99, resolvedBy: 2, suspendedUntil: null, createdAt: '2026-09-03T00:00:00Z' }
    const first: ViolationPage = { items: [item], nextCursor: 'page2', hasNext: true, sellerStatus: 'PERMANENTLY_SUSPENDED', sellSuspendedUntil: null }
    const violations = vi.spyOn(profileWorkspace, 'violations').mockResolvedValueOnce(first).mockResolvedValueOnce({ ...first, nextCursor: 'page3', items: [item, { ...item, id: 2, sequenceNo: 2 }] }).mockRejectedValueOnce(new ApiError(403, 'FORBIDDEN', '권한 없음'))
    renderAt('/my/violations'); await screen.findByText('3차 · 허위 연석 정보')
    await userEvent.click(screen.getByRole('button', { name: '이력 더 보기' })); await screen.findByText('2차 · 허위 연석 정보')
    expect(screen.getAllByRole('article')).toHaveLength(2)
    expect(violations).toHaveBeenLastCalledWith('preview-profile', 4021, 'page2')
    await userEvent.click(screen.getByRole('button', { name: '이력 더 보기' })); await screen.findByRole('alert')
    expect(screen.queryAllByRole('article')).toHaveLength(0)
  })
})
describe('profile image card', () => {
  it('용량이 큰 사진은 서버 요청 없이 즉시 안내한다', async () => {
    const upload = vi.spyOn(profileWorkspace, 'uploadProfileImage')
    renderAt()

    const file = new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'large.jpg', { type: 'image/jpeg' })
    fireEvent.change(await screen.findByLabelText('사진 변경'), { target: { files: [file] } })

    expect(await screen.findByRole('alert')).toHaveTextContent('5MB 이하')
    expect(upload).not.toHaveBeenCalled()
  })

  it('지원하지 않는 형식은 서버 요청 없이 즉시 안내한다', async () => {
    const upload = vi.spyOn(profileWorkspace, 'uploadProfileImage')
    renderAt()

    const file = new File([new Uint8Array([1, 2, 3])], 'photo.webp', { type: 'image/webp' })
    fireEvent.change(await screen.findByLabelText('사진 변경'), { target: { files: [file] } })

    expect(await screen.findByRole('alert')).toHaveTextContent('JPEG 또는 PNG')
    expect(upload).not.toHaveBeenCalled()
  })

  it('사진을 올리면 미리보기가 바뀌고 입력 중이던 닉네임이 남는다', async () => {
    const user = userEvent.setup()
    renderAt()

    await user.clear(await screen.findByLabelText('닉네임'))
    await user.type(screen.getByLabelText('닉네임'), '고치는중')
    const file = new File([new Uint8Array([0xff, 0xd8, 0xff])], 'photo.jpg', { type: 'image/jpeg' })
    await user.upload(screen.getByLabelText('사진 변경'), file)

    expect(await screen.findByText('사진을 저장했습니다.')).toBeInTheDocument()
    expect(screen.getByLabelText('닉네임')).toHaveValue('고치는중')
  })

  it('사진을 올린 뒤에도 닉네임 저장이 버전 충돌 없이 된다', async () => {
    const user = userEvent.setup()
    renderAt()

    const file = new File([new Uint8Array([0xff, 0xd8, 0xff])], 'photo.jpg', { type: 'image/jpeg' })
    await user.upload(await screen.findByLabelText('사진 변경'), file)
    await user.clear(screen.getByLabelText('닉네임'))
    await user.type(screen.getByLabelText('닉네임'), '새이름')
    await user.click(screen.getByRole('button', { name: '닉네임 저장' }))

    expect(await screen.findByText('닉네임을 저장했습니다.')).toBeInTheDocument()
  })

  it('사진을 지우면 이니셜로 돌아간다', async () => {
    const user = userEvent.setup()
    renderAt()

    const file = new File([new Uint8Array([0xff, 0xd8, 0xff])], 'photo.jpg', { type: 'image/jpeg' })
    await user.upload(await screen.findByLabelText('사진 변경'), file)
    await user.click(await screen.findByRole('button', { name: '사진 삭제' }))
    await user.click(await screen.findByRole('button', { name: '삭제' }))

    expect(await screen.findByText('사진을 삭제했습니다.')).toBeInTheDocument()
  })

  it('사진 삭제는 확인을 거친다 — 취소하면 지우지 않는다', async () => {
    const remove = vi.spyOn(profileWorkspace, 'deleteProfileImage')
    const user = userEvent.setup()
    renderAt()

    const file = new File([new Uint8Array([0xff, 0xd8, 0xff])], 'photo.jpg', { type: 'image/jpeg' })
    await user.upload(await screen.findByLabelText('사진 변경'), file)
    await screen.findByText('사진을 저장했습니다.')
    await user.click(screen.getByRole('button', { name: '사진 삭제' }))

    expect(await screen.findByRole('dialog', { name: '프로필 사진을 삭제할까요?' })).toBeInTheDocument()
    expect(remove).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: '취소' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(remove).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: '사진 삭제' })).toBeInTheDocument()
  })

  it('사진을 지운 뒤에도 닉네임 저장이 버전 충돌 없이 된다', async () => {
    const user = userEvent.setup()
    renderAt()

    const file = new File([new Uint8Array([0xff, 0xd8, 0xff])], 'photo.jpg', { type: 'image/jpeg' })
    await user.upload(await screen.findByLabelText('사진 변경'), file)
    await user.click(await screen.findByRole('button', { name: '사진 삭제' }))
    await user.click(await screen.findByRole('button', { name: '삭제' }))
    await screen.findByText('사진을 삭제했습니다.')

    await user.clear(screen.getByLabelText('닉네임'))
    await user.type(screen.getByLabelText('닉네임'), '지운뒤이름')
    await user.click(screen.getByRole('button', { name: '닉네임 저장' }))

    expect(await screen.findByText('닉네임을 저장했습니다.')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
