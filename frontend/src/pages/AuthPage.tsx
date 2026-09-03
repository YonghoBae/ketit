import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import { ApiError } from '../api'
import { useAuth } from '../auth/AuthProvider'
import { USE_MOCK_API } from '../config/runtime'
import Button from '../features/common/Button'
import TextField from '../features/common/TextField'

const errorMessages: Record<string, string> = {
  AUTHENTICATION_FAILED: '이메일 또는 비밀번호를 확인해주세요.',
  EMAIL_DUPLICATE: '이미 사용 중인 이메일입니다.',
  NICKNAME_DUPLICATE: '이미 사용 중인 닉네임입니다.',
  VALIDATION_FAILED: '입력 형식을 다시 확인해주세요.',
  RATE_LIMITED: '요청이 너무 많습니다. 잠시 후 다시 시도해주세요.',
}

export default function AuthPage({ mode }: { mode: 'login' | 'signup' }) {
  const auth = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [nickname, setNickname] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  const isLogin = mode === 'login'
  const requestedPath = (location.state as { from?: string } | null)?.from
  const destination = requestedPath?.startsWith('/') && !requestedPath.startsWith('//')
    ? requestedPath
    : '/'

  if (auth.token) return <Navigate to={destination} replace />

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError('')
    setFieldErrors({})
    setSubmitting(true)
    try {
      if (isLogin) await auth.login(email.trim(), password)
      else await auth.signup(email.trim(), password, nickname.trim())
      navigate(destination, { replace: true })
    } catch (cause) {
      if (cause instanceof ApiError) {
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
        <Link className="inline-flex min-h-11 items-center text-xl font-black tracking-[-0.05em] text-ink" to="/">KETIT</Link>
        <p className="mt-7 text-xs font-extrabold text-green-deep">안전한 티켓 거래의 시작</p>
        <h1 id="auth-title" className="mt-2 text-[28px] font-black tracking-[-0.04em] text-ink">{isLogin ? '다시 만나서 반가워요' : 'KETIT 계정 만들기'}</h1>
        <p className="mt-3 text-sm leading-6 text-ink-secondary">에스크로 안전결제와 예약구매를 한 계정에서 이용하세요.</p>
        {USE_MOCK_API && (
          <p className="mt-5 rounded-md border border-green-line bg-green-soft px-4 py-3 text-xs leading-5 text-green-deep">
            현재 화면은 API 연동 미리보기입니다. 실제 가입과 로그인 확인에는 인증 서버 연결이 필요합니다.
          </p>
        )}
        <form className="mt-7 grid gap-5" onSubmit={submit} noValidate>
          {!isLogin && <TextField label="닉네임" value={nickname} onChange={(event) => setNickname(event.target.value)} minLength={1} maxLength={30} required autoComplete="nickname" error={fieldErrors.nickname} />}
          <TextField label="이메일" type="email" value={email} onChange={(event) => setEmail(event.target.value)} maxLength={120} required autoComplete="email" error={fieldErrors.email} />
          <TextField label="비밀번호" type="password" value={password} onChange={(event) => setPassword(event.target.value)} minLength={8} maxLength={72} required autoComplete={isLogin ? 'current-password' : 'new-password'} error={fieldErrors.password} hint={!isLogin ? '8자 이상 72자 이하로 입력해주세요.' : undefined} />
          {error && <p className="rounded-md bg-red-50 px-4 py-3 text-sm leading-5 text-red-800" role="alert">{error}</p>}
          <Button type="submit" busy={submitting} className="w-full">{submitting ? '처리 중…' : (isLogin ? '로그인' : '가입하고 로그인')}</Button>
        </form>
        <p className="mt-6 text-center text-sm text-ink-secondary">{isLogin ? '처음 오셨나요?' : '이미 계정이 있나요?'} <Link className="inline-flex min-h-11 items-center font-extrabold text-green-deep" to={isLogin ? '/signup' : '/login'} state={{ from: destination }}>{isLogin ? '회원가입' : '로그인'}</Link></p>
      </section>
    </main>
  )
}

