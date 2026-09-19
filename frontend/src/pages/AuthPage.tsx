import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import BackButton from '../AppShell/BackButton'
import Brand from '../AppShell/Brand'
import { ApiError } from '../api'
import { useAuth } from '../auth/AuthProvider'
import { USE_MOCK_API } from '../config/runtime'
import PhoneVerificationPanel from '../features/account/PhoneVerificationPanel'
import Button from '../features/common/Button'
import TextField from '../features/common/TextField'

const errorMessages: Record<string, string> = {
  AUTHENTICATION_FAILED: '이메일 또는 비밀번호를 확인해주세요.',
  EMAIL_DUPLICATE: '이미 사용 중인 이메일입니다.',
  NICKNAME_DUPLICATE: '이미 사용 중인 닉네임입니다.',
  VALIDATION_FAILED: '입력 형식을 다시 확인해주세요.',
  PHONE_NOT_VERIFIED: '휴대전화 인증을 다시 완료해주세요.',
  PHONE_CODE_EXPIRED: '휴대전화 인증이 만료되었습니다. 새 코드를 요청해주세요.',
  PHONE_CODE_DISCARDED: '휴대전화 인증이 무효가 되었습니다. 새 코드를 요청해주세요.',
  PHONE_VERIFICATION_NOT_FOUND: '휴대전화 인증을 찾을 수 없습니다. 새 코드를 요청해주세요.',
  PHONE_NUMBER_TAKEN: '다른 계정에서 이미 인증한 번호입니다.',
  FORBIDDEN: '휴대전화 인증을 다시 완료해주세요.',
  RATE_LIMITED: '요청이 너무 많습니다. 잠시 후 다시 시도해주세요.',
}

export default function AuthPage({ mode }: { mode: 'login' | 'signup' }) {
  const auth = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [passwordConfirm, setPasswordConfirm] = useState('')
  const [nickname, setNickname] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  // 티켓은 id와 코드가 한 쌍이다 — 코드가 소유 증표라 id만 들고 있으면 가입이 403이다.
  const [ticket, setTicket] = useState<{ id: number; code: string } | null>(null)
  // 인증 티켓이 서버에서 무효가 되면 패널을 새로 마운트해 "코드 받기" 상태로 되돌린다.
  const [panelKey, setPanelKey] = useState(0)

  const isLogin = mode === 'login'
  const state = location.state as { from?: string; notice?: string } | null
  const requestedPath = state?.from
  const destination = requestedPath?.startsWith('/') && !requestedPath.startsWith('//')
    ? requestedPath
    : '/'

  if (auth.token) return <Navigate to={destination} replace />

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError('')
    setFieldErrors({})
    const verified = ticket
    if (!isLogin && verified === null) return
    // 확인 입력은 화면의 오타 방지 장치다. 서버로 보내지 않는다 — 보내면 같은 규칙이 두 곳에 생긴다.
    if (!isLogin && password !== passwordConfirm) {
      setFieldErrors({ passwordConfirm: '비밀번호가 일치하지 않습니다.' })
      return
    }
    setSubmitting(true)
    try {
      if (isLogin) await auth.login(email.trim(), password)
      else if (verified !== null) await auth.signup(email.trim(), password, nickname.trim(), verified.id, verified.code)
      navigate(destination, { replace: true })
    } catch (cause) {
      if (cause instanceof ApiError) {
        // FORBIDDEN도 티켓 문제다 — 코드가 티켓의 소유 증표라 불일치는 403으로 온다.
        if (cause.code.startsWith('PHONE_') || cause.code === 'FORBIDDEN') {
          setTicket(null)
          setPanelKey((value) => value + 1)
        }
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
      <section className="w-full max-w-[440px] rounded-lg border border-line bg-surface p-6 shadow-md sm:p-9" aria-labelledby="auth-title">
        <div className="flex items-center gap-1">
          <BackButton className="-ml-3 shrink-0" />
          <Brand size="small" />
        </div>
        <p className="mt-7 text-xs font-extrabold text-brand-green">안전한 티켓 거래의 시작</p>
        <h1 id="auth-title" className="mt-2 text-[28px] font-black tracking-[-0.04em] text-ink">{isLogin ? '다시 만나서 반가워요' : 'KETIT 계정 만들기'}</h1>
        <p className="mt-3 text-sm leading-6 text-ink-secondary">에스크로 안전결제와 자동구매를 한 계정에서 이용하세요.</p>
        {USE_MOCK_API && (
          <p className="mt-5 rounded-md border border-green-line bg-green-soft px-4 py-3 text-xs leading-5 text-brand-green">
            현재 화면은 API 연동 미리보기입니다. 실제 가입과 로그인 확인에는 인증 서버 연결이 필요합니다.
          </p>
        )}
        {!isLogin && (
          <div className="mt-7 border-t border-line pt-5">
            <PhoneVerificationPanel key={panelKey} purpose="SIGNUP" onVerified={(verificationId, code) => setTicket({ id: verificationId, code })} onInvalidated={() => setTicket(null)} />
          </div>
        )}
        {state?.notice && <p className="mt-5 rounded-md border border-green-line bg-green-soft px-4 py-3 text-sm leading-5 text-brand-green" role="status">{state.notice}</p>}
        <form className="mt-7 grid gap-5" onSubmit={submit} noValidate>
          {!isLogin && <TextField label="닉네임" value={nickname} onChange={(event) => setNickname(event.target.value)} minLength={1} maxLength={30} required autoComplete="nickname" error={fieldErrors.nickname} />}
          <TextField label="이메일" type="email" value={email} onChange={(event) => setEmail(event.target.value)} maxLength={120} required autoComplete="email" error={fieldErrors.email} />
          <TextField label="비밀번호" type="password" value={password} onChange={(event) => setPassword(event.target.value)} minLength={8} maxLength={72} required autoComplete={isLogin ? 'current-password' : 'new-password'} error={fieldErrors.password} hint={!isLogin ? '8자 이상 72자 이하로 입력해주세요.' : undefined} />
          {!isLogin && <TextField label="비밀번호 확인" type="password" value={passwordConfirm} onChange={(event) => setPasswordConfirm(event.target.value)} minLength={8} maxLength={72} required autoComplete="new-password" error={fieldErrors.passwordConfirm} />}
          {error && <p className="rounded-md bg-red-50 px-4 py-3 text-sm leading-5 text-red-800" role="alert">{error}</p>}
          <Button type="submit" busy={submitting} disabled={!isLogin && ticket === null} className="w-full">{submitting ? '처리 중…' : (isLogin ? '로그인' : '가입하고 로그인')}</Button>
          {!isLogin && ticket === null && <p className="text-xs text-ink-secondary">휴대전화 인증을 먼저 완료해주세요.</p>}
        </form>
        <p className="mt-6 text-center text-sm text-ink-secondary">{isLogin ? '처음 오셨나요?' : '이미 계정이 있나요?'} <Link className="inline-flex min-h-11 items-center font-extrabold text-brand-green" to={isLogin ? '/signup' : '/login'} state={{ from: destination }}>{isLogin ? '회원가입' : '로그인'}</Link></p>
        {isLogin && <p className="mt-1 text-center text-sm text-ink-secondary"><Link className="inline-flex min-h-11 items-center font-extrabold text-brand-green" to="/password-reset">비밀번호를 잊으셨나요?</Link></p>}
      </section>
    </main>
  )
}

