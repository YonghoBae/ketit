import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import ProfileImageCard from './ProfileImageCard'
import { profileWorkspace } from './workspace'
import { downscaleImage } from '../common/downscaleImage'
import type { UserProfile } from '../../api/types'

// jsdom에는 canvas가 없다 — 줄이는 단계만 가짜로 바꾼다.
vi.mock('../common/downscaleImage', async (importOriginal) => ({
  ...await importOriginal<typeof import('../common/downscaleImage')>(),
  downscaleImage: vi.fn(),
}))

afterEach(() => vi.restoreAllMocks())

describe('ProfileImageCard', () => {
  it('5MB를 넘는 사진은 긴 변 1024px로 줄여서 올린다', async () => {
    const shrunk = new File([new Uint8Array(300_000)], 'me.jpg', { type: 'image/jpeg' })
    vi.mocked(downscaleImage).mockResolvedValue(shrunk)
    const upload = vi.spyOn(profileWorkspace, 'uploadProfileImage').mockResolvedValue({ profileImageUrl: '/p/new', version: 2 })
    const onChanged = vi.fn()
    const profile = { nickname: '티켓러', profileImageUrl: null, version: 1 } as unknown as UserProfile
    render(<ProfileImageCard profile={profile} token="t" onChanged={onChanged} />)

    const original = new File([new Uint8Array(9 * 1024 * 1024)], 'me.png', { type: 'image/png' })
    fireEvent.change(screen.getByLabelText('사진 변경'), { target: { files: [original] } })

    expect(await screen.findByText('사진을 저장했습니다.')).toBeInTheDocument()
    expect(downscaleImage).toHaveBeenCalledWith(original, { maxEdge: 1024, maxBytes: 5 * 1024 * 1024, acceptTypes: ['image/jpeg', 'image/png'] })
    expect(upload).toHaveBeenCalledWith('t', shrunk)
    expect(onChanged).toHaveBeenCalledWith({ profileImageUrl: '/p/new', version: 2 })
  })
})
