import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ApiError } from '../../api/client'
import type { UserProfile } from '../../api/types'
import { useAuth } from '../../auth/AuthProvider'
import { USE_MOCK_API } from '../../config/runtime'
import Button from '../../features/common/Button'
import TextField from '../../features/common/TextField'
import { LoadingState } from '../../features/common/AsyncState'
import { cardClass } from '../../features/my/ui'
import { useMyProfile } from '../../features/profile/useProfileResource'
import { profileWorkspace } from '../../features/profile/workspace'
import { ProfileError } from '../../features/profile/ProfileFeedback'
import ProfileImageCard from '../../features/profile/ProfileImageCard'
import PhoneVerificationPanel from '../../features/account/PhoneVerificationPanel'

function ProfileForm({ initial, token, reload }: { initial: UserProfile; token: string; reload: () => void }) {
  const { refreshUser } = useAuth()
  const [profile, setProfile] = useState(initial)
  const [nickname, setNickname] = useState(initial.nickname)
  const [fieldError, setFieldError] = useState('')
  const [error, setError] = useState<unknown>(null)
  const [notice, setNotice] = useState('')
  const [locked, setLocked] = useState(false)
  const [busy, setBusy] = useState(false)
  // 재조회가 끝나 initial이 바뀌어도 폼을 다시 마운트하지 않는다. 서버 값이 바뀐 필드만 따라가고,
  // 사용자가 "다시 시작"을 누른 재조회일 때만 입력·잠금을 처음 상태로 돌린다.
  const [server, setServer] = useState(initial)
  const [restarting, setRestarting] = useState(false)
  if (initial !== server) {
    setServer(initial); setProfile(initial)
    if (restarting) { setRestarting(false); setNickname(initial.nickname); setFieldError(''); setError(null); setNotice(''); setLocked(false) }
    else if (initial.nickname !== server.nickname) setNickname(initial.nickname)
  }
  const restart = () => { setRestarting(true); reload() }
  const pending = useRef(false)
  const active = useRef(true)
  useEffect(() => { active.current = true; return () => { active.current = false } }, [])
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (pending.current || locked) return
    setFieldError(''); setError(null); setNotice('')
    const trimmed = nickname.trim()
    if (!trimmed || trimmed.length > 30) { setFieldError('닉네임은 1~30자로 입력해주세요.'); return }
    if (trimmed === profile.nickname) { setNotice('변경한 내용이 없습니다.'); return }
    pending.current = true; setBusy(true)
    try {
      const next = await profileWorkspace.updateMe(token, { nickname: trimmed, version: profile.version })
      if (!active.current) return
      setProfile(next); setNickname(next.nickname); setNotice('닉네임을 저장했습니다.')
      if (!USE_MOCK_API) await refreshUser().catch(() => { if (active.current) setNotice('닉네임은 저장됐습니다. 다른 화면의 계정 정보는 새로고침 후 확인해주세요.') })
    } catch (caught) {
      if (!active.current) return
      if (caught instanceof ApiError && (caught.code === 'NICKNAME_DUPLICATE' || caught.status === 422)) setFieldError(caught.userMessage)
      else { setError(caught); setLocked(true) }
    } finally { pending.current = false; if (active.current) setBusy(false) }
  }
  if (error instanceof ApiError && (error.status === 401 || error.status === 403)) return <ProfileError error={error} retry={restart} />
  return <><ProfileImageCard profile={profile} token={token} onChanged={next => setProfile(current => ({ ...current, ...next }))} />
  <form onSubmit={event => void submit(event)} className={`${cardClass} grid gap-5`}>
    <TextField label="닉네임" value={nickname} maxLength={30} onChange={event => { setNickname(event.target.value); setFieldError(''); setNotice('') }} hint="1~30자 · 다른 회원과 중복되지 않는 닉네임" error={fieldError} disabled={busy || locked} autoComplete="nickname" />
    <TextField label="이메일" value={profile.email} readOnly />
    <TextField label="휴대전화" value={profile.phoneNumber ?? '등록되지 않음'} readOnly hint={profile.phoneVerified ? '인증 완료' : '미인증'} />
    <Button type="submit" busy={busy} disabled={locked}>닉네임 저장</Button>
    {notice && <p role="status">{notice}</p>}
    {!!error && <ProfileError error={error} retry={restart} />}
    {locked && <div className="grid gap-2 text-sm"><p>최신 정보를 다시 조회한 뒤 수정해주세요. 다시 조회하면 입력 중인 내용이 초기화됩니다.</p><Button variant="secondary" onClick={restart}>최신 정보로 다시 시작</Button></div>}
  </form>
  {/* 인증 완료 안내는 이 패널의 상태다. 재조회가 ProfileForm을 다시 마운트하지 않으므로(위 initial 동기화)
      인증 성공 뒤 reload가 끝나도 "인증이 완료되었습니다"가 남는다. */}
  <div className={cardClass}><PhoneVerificationPanel purpose="CHANGE" token={token} verifiedPhoneNumber={profile.phoneVerified ? profile.phoneNumber : null} onVerified={async () => { await refreshUser(); reload() }} /></div></>
}
export default function ProfileEditPage() {
  // 재조회 중에도 이전 프로필을 그린 채로 둔다 — 비우면 폼과 인증 패널이 통째로 다시 마운트된다.
  const { data, token, loading, error, reload } = useMyProfile({ keepData: true })
  return <div className="grid w-full gap-4"><h1 className="sr-only">프로필 관리</h1>
    {loading && !data && <LoadingState />}{!!error && <ProfileError error={error} retry={() => void reload()} />}
    {data && token && <ProfileForm key={`${token}:${data.id}`} initial={data} token={token} reload={() => void reload()} />}
  </div>
}
