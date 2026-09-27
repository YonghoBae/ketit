import { useRef, useState } from 'react'
import { ApiError } from '../../api/client'
import type { UserProfile } from '../../api/types'
import Button from '../common/Button'
import Modal from '../common/Modal'
import { cardClass } from '../my/ui'
import { profileWorkspace } from './workspace'
import Avatar from './Avatar'
import { downscaleImage } from '../common/downscaleImage'

const MAX_PROFILE_IMAGE_BYTES = 5 * 1024 * 1024
const PROFILE_IMAGE_TYPES = ['image/jpeg', 'image/png']
/** 서버가 어차피 256×256으로 바꿔 저장하므로(`ACC-PROF-006`) 긴 변 1024px이면 충분하다. */
const PROFILE_IMAGE_MAX_EDGE = 1024

/**
 * 프로필 사진 등록·교체·삭제(`ACC-PROF-006`).
 *
 * **닉네임 폼과 별도 카드다.** 닉네임은 `version`을 함께 보내는 폼이고 사진은 `version` 없이
 * 바로 올라간다. 한 `<form>`에 섞으면 제출 경로가 둘이 된다.
 *
 * 업로드는 성공하면 부모에게 새 `version`을 올린다 — 사진 변경도 `user.version`을 올리므로,
 * 화면이 옛 버전을 들고 있으면 곧이어 누른 닉네임 저장이 409가 된다(`ACC-PROF-002`).
 * 삭제는 반대다 — 실제 서버가 `version`을 올리지 않으므로 여기서도 올리지 않는다. 클라이언트가
 * 먼저 올리면 화면이 서버보다 앞서가서, 다음 닉네임 저장이 실제로는 맞는 버전인데도 409로 막힌다.
 */
export default function ProfileImageCard({
  profile,
  token,
  onChanged,
}: {
  profile: UserProfile
  token: string
  onChanged: (next: { profileImageUrl: string | null; version: number }) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  // 삭제에는 되돌리기가 없다 — 다시 쓰려면 파일을 다시 골라 올려야 한다. 예전엔 버튼 한 번에 바로
  // 지워졌고 `사진 변경` 바로 아래라 잘못 누르기 쉬웠다. 그래서 한 번 더 묻는다.
  const [confirmOpen, setConfirmOpen] = useState(false)

  async function upload(picked: File | undefined) {
    if (!picked || busy) return
    setNotice(''); setError(''); setBusy(true)
    try {
      // 폰 원본은 5MB를 쉽게 넘는다. 먼저 기기에서 줄이고, 줄이지 못했거나 줄여도 크면 아래에서 거절한다.
      const file = await downscaleImage(picked, { maxEdge: PROFILE_IMAGE_MAX_EDGE, maxBytes: MAX_PROFILE_IMAGE_BYTES, acceptTypes: PROFILE_IMAGE_TYPES })
      if (file.size > MAX_PROFILE_IMAGE_BYTES) {
        setError('프로필 사진은 5MB 이하만 등록할 수 있어요.')
        return
      }
      if (!PROFILE_IMAGE_TYPES.includes(file.type)) {
        setError('JPEG 또는 PNG 형식의 사진만 등록할 수 있어요.')
        return
      }
      const next = await profileWorkspace.uploadProfileImage(token, file)
      onChanged(next)
      setNotice('사진을 저장했습니다.')
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.userMessage : '사진을 저장하지 못했습니다.')
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }

  async function remove() {
    if (busy) return
    setConfirmOpen(false)
    setNotice(''); setError(''); setBusy(true)
    try {
      await profileWorkspace.deleteProfileImage(token)
      onChanged({ profileImageUrl: null, version: profile.version })
      setNotice('사진을 삭제했습니다.')
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.userMessage : '사진을 삭제하지 못했습니다.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className={`${cardClass} grid gap-4`} aria-label="프로필 사진">
      <div className="flex items-center gap-4">
        <Avatar nickname={profile.nickname} imageUrl={profile.profileImageUrl} />
        <div className="grid gap-1">
          <label className="inline-flex min-h-11 w-fit cursor-pointer items-center rounded-pill border border-line px-4 text-sm font-bold">
            사진 변경
            <input
              ref={input}
              type="file"
              accept="image/jpeg,image/png"
              className="sr-only"
              disabled={busy}
              onChange={event => void upload(event.target.files?.[0])}
            />
          </label>
          <p className="text-xs text-ink-secondary">JPEG · PNG · 5MB 이하</p>
        </div>
      </div>
      {profile.profileImageUrl && (
        <Button variant="secondary" onClick={() => setConfirmOpen(true)} disabled={busy}>사진 삭제</Button>
      )}
      {notice && <p role="status" className="text-sm">{notice}</p>}
      {error && <p role="alert" className="text-sm">{error}</p>}
      <Modal open={confirmOpen} onClose={() => setConfirmOpen(false)} title="프로필 사진을 삭제할까요?" placement="bottom">
        <p className="text-sm leading-6 text-ink-secondary">삭제하면 닉네임 첫 글자로 표시돼요. 다시 쓰려면 사진을 새로 올려야 해요.</p>
        <div className="mt-4 flex gap-2">
          <Button variant="secondary" onClick={() => setConfirmOpen(false)}>취소</Button>
          <Button onClick={() => void remove()}>삭제</Button>
        </div>
      </Modal>
    </section>
  )
}
