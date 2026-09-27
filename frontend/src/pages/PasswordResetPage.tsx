import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import BackButton from '../AppShell/BackButton'
import Brand from '../AppShell/Brand'
import { ApiError, accountApi } from '../api'
import { useAuth } from '../auth/AuthProvider'
import { USE_MOCK_API } from '../config/runtime'
import PhoneVerificationPanel from '../features/account/PhoneVerificationPanel'
import { PASSWORD_HINT, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, newPasswordError } from '../features/account/passwordRules'
import Button from '../features/common/Button'
import { buttonClass } from '../features/common/buttonStyles'
import TextField from '../features/common/TextField'

/** 이 화면이 실제로 받을 수 있는 코드만 둔다 — 가입 전용 오류는 여기 오지 않는다. */
const errorMessages: Record<string, string> = {
  FORBIDDEN: '휴대전화 인증을 다시 완료해주세요.',
  PHONE_VERIFICATION_NOT_FOUND: '휴대전화 인증을 찾을 수 없습니다. 새 코드를 요청해주세요.',
  ACCOUNT_NOT_FOUND: '이 번호로 가입한 계정이 없습니다. 회원가입을 진행해주세요.',
  PHONE_NOT_VERIFIED: '휴대전화 인증을 다시 완료해주세요.',
  PHONE_CODE_DISCARDED: '휴대전화 인증이 무효가 되었습니다. 새 코드를 요청해주세요.',
  PHONE_CODE_EXPIRED: '휴대전화 인증이 만료되었습니다. 새 코드를 요청해주세요.',
  RATE_LIMITED: '요청이 너무 많습니다. 잠시 후 다시 시도해주세요.',
  VALIDATION_FAILED: '입력 형식을 다시 확인해주세요.',
}

export default function PasswordResetPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const auth = useAuth()
  const changingPassword = auth.token !== null && new URLSearchParams(location.search).get('mode') === 'change'
  const accountEmail = changingPassword ? auth.user?.email ?? '' : ''
  const [password, setPassword] = useState('')
  const [passwordConfirm, setPasswordConfirm] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [signupOffered, setSignupOffered] = useState(false)
  // 티켓은 id와 코드가 한 쌍이다 — 코드가 소유 증표라 id만으로는 재설정이 403이다.
  const [ticket, setTicket] = useState<{ id: number; code: string } | null>(null)
  // 인증 티켓이 서버에서 무효가 되면 패널을 새로 마운트해 "코드 받기" 상태로 되돌린다.
  const [panelKey, setPanelKey] = useState(0)

  /** 티켓이 바뀌면 앞선 오류는 더 이상 그 티켓의 것이 아니다. 특히 ACCOUNT_NOT_FOUND가
   * 남아 있으면 폼이 계속 감춰져 다른 번호로 다시 인증해도 빠져나갈 길이 없다. */
  function clearError() {
    setError('')
    setFieldErrors({})
    setSignupOffered(false)
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    clearError()
    const verified = ticket
    if (verified === null) return
    // 가입과 같은 규칙을 제출 전에 본다. 예전에는 7자를 넣어도 서버 422가 돌아온 뒤에야
    // 알았다. 서버가 같은 판정을 다시 하므로 여기는 왕복을 줄이는 장치일 뿐이다.
    const invalid: Record<string, string> = {}
    const passwordError = newPasswordError(password)
    if (passwordError) invalid.newPassword = passwordError
    if (password !== passwordConfirm) invalid.passwordConfirm = '비밀번호가 일치하지 않습니다.'
    if (Object.keys(invalid).length > 0) {
      setFieldErrors(invalid)
      document.getElementById(invalid.newPassword ? 'reset-newPassword' : 'reset-passwordConfirm')?.focus()
      return
    }
    setSubmitting(true)
    try {
      // 목업에서는 서버를 부르지 않는다 — 패널과 같은 규칙이다.
      if (!USE_MOCK_API) await accountApi.resetPassword({ phoneVerificationId: verified.id, code: verified.code, newPassword: password })
      // 재설정 API는 서버의 모든 리프레시 세션을 폐기한다(ACC-AUTH-008).
      // 브라우저에 남은 액세스/리프레시 토큰도 지워야 로그인 화면이 다시 홈으로
      // 보내지 않고, 새 비밀번호로 로그인하는 한 가지 흐름만 남는다.
      if (auth.token !== null) await auth.logout()
      navigate('/login', { replace: true, state: { notice: '비밀번호가 변경되었습니다. 새 비밀번호로 로그인해주세요.' } })
    } catch (cause) {
      if (cause instanceof ApiError) {
        // FORBIDDEN도 티켓 문제다 — 코드가 티켓의 소유 증표라 불일치는 403으로 온다.
        if (cause.code.startsWith('PHONE_') || cause.code === 'FORBIDDEN') {
          setTicket(null)
          setPanelKey((value) => value + 1)
        }
        if (cause.code === 'ACCOUNT_NOT_FOUND') setSignupOffered(true)
        setError(errorMessages[cause.code] ?? cause.userMessage)
        setFieldErrors(Object.fromEntries(cause.fieldErrors.map((item) => [item.field, item.message])))
      } else {
        setError('요청을 처리하지 못했습니다.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-page px-5 py-8">
      <section className="w-full max-w-[440px] rounded-lg border border-line bg-surface p-6 shadow-md sm:p-9" aria-labelledby="password-reset-title">
        <div className="flex items-center gap-1">
          <BackButton className="-ml-3 shrink-0" />
          <Brand size="small" />
        </div>
        <p className="mt-7 text-xs font-extrabold text-brand-green">{changingPassword ? '계정 보안' : '비밀번호 찾기'}</p>
        <h1 id="password-reset-title" className="mt-2 text-[28px] font-black tracking-[-0.04em] text-ink">새 비밀번호 설정</h1>
        <p className="mt-3 text-sm leading-6 text-ink-secondary">
          {changingPassword
            ? '가입할 때 인증한 휴대전화번호로 본인을 확인한 뒤 비밀번호를 변경합니다.'
            : '가입할 때 인증한 휴대전화번호로 본인을 확인한 뒤 새 비밀번호를 정합니다. 이메일은 묻지 않습니다.'}
        </p>
        <div className="mt-7 border-t border-line pt-5">
          <PhoneVerificationPanel key={panelKey} purpose="PASSWORD_RESET" onVerified={(verificationId, code) => { clearError(); setTicket({ id: verificationId, code }) }} onInvalidated={() => { clearError(); setTicket(null) }} />
        </div>
        {/* 오류는 폼 밖에 둔다 — PHONE_* 오류는 티켓을 비워 폼을 감추기 때문이다. */}
        {error && <p className="mt-5 rounded-md bg-red-50 px-4 py-3 text-sm leading-5 text-red-800" role="alert">{error}</p>}
        {signupOffered && <Link className={`mt-3 w-full ${buttonClass('secondary')}`} to="/signup">회원가입 하러 가기</Link>}
        {ticket !== null && !signupOffered && (
          <form className="mt-7 grid gap-5 border-t border-line pt-5" onSubmit={submit} noValidate>
            {/* 비밀번호 관리자는 새 비밀번호를 어느 계정에 덮어쓸지 같은 폼의 `username`으로 정한다.
                이 화면은 이메일을 묻지 않으므로(ACC-AUTH-008) 로그인해 들어온 변경 모드에서만
                아는 이메일을 숨겨 싣는다. 모르는 값을 지어 넣지는 않는다. */}
            {accountEmail && <input type="email" name="username" autoComplete="username" value={accountEmail} readOnly hidden />}
            <TextField id="reset-newPassword" label="새 비밀번호" type="password" revealable value={password} onChange={(event) => setPassword(event.target.value)} minLength={PASSWORD_MIN_LENGTH} maxLength={PASSWORD_MAX_LENGTH} required autoComplete="new-password" error={fieldErrors.newPassword} hint={PASSWORD_HINT} />
            <TextField id="reset-passwordConfirm" label="새 비밀번호 확인" type="password" revealable value={passwordConfirm} onChange={(event) => setPasswordConfirm(event.target.value)} minLength={PASSWORD_MIN_LENGTH} maxLength={PASSWORD_MAX_LENGTH} required autoComplete="new-password" error={fieldErrors.passwordConfirm} />
            {/* 재설정은 이 회원의 세션을 전부 폐기한다(ACC-AUTH-008). 이 기기도 로그인 화면으로
                돌아가므로, 누르기 전에 알린다. */}
            {changingPassword && <p className="text-sm text-ink-secondary">변경하면 이 기기에서 로그아웃되고, 다른 기기에서도 다시 로그인해야 해요.</p>}
            <Button type="submit" busy={submitting} className="w-full">{submitting ? '처리 중…' : '비밀번호 변경'}</Button>
          </form>
        )}
        {!changingPassword && <p className="mt-6 text-center text-sm text-ink-secondary">비밀번호가 기억났나요? <Link className="inline-flex min-h-11 items-center font-extrabold text-brand-green" to="/login">로그인</Link></p>}
      </section>
    </main>
  )
}
