import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import { ApiError } from '../api'
import { useAuth } from '../auth/AuthProvider'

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

  if (auth.token) return <Navigate to="/" replace />
  const isLogin = mode === 'login'

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      if (isLogin) await auth.login(email.trim(), password)
      else await auth.signup(email.trim(), password, nickname.trim())
      const from = (location.state as { from?: string } | null)?.from
      navigate(from ?? '/', { replace: true })
    } catch (cause) {
      setError(cause instanceof ApiError ? (errorMessages[cause.code] ?? cause.message) : '요청을 처리하지 못했습니다.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-panel" aria-labelledby="auth-title">
        <Link className="auth-brand" to="/">KETIT</Link>
        <p className="auth-eyebrow">안전한 티켓 거래의 시작</p>
        <h1 id="auth-title">{isLogin ? '다시 만나서 반가워요' : 'KETIT 계정 만들기'}</h1>
        <p className="auth-description">에스크로 안전결제와 예약구매를 한 계정에서 이용하세요.</p>
        <form className="auth-form" onSubmit={submit}>
          {!isLogin && <label>닉네임<input value={nickname} onChange={(e) => setNickname(e.target.value)} minLength={1} maxLength={30} required autoComplete="nickname" /></label>}
          <label>이메일<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={120} required autoComplete="email" /></label>
          <label>비밀번호<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={8} maxLength={72} required autoComplete={isLogin ? 'current-password' : 'new-password'} /></label>
          {error && <p className="auth-error" role="alert">{error}</p>}
          <button className="auth-submit" disabled={submitting}>{submitting ? '처리 중…' : (isLogin ? '로그인' : '가입하고 로그인')}</button>
        </form>
        <p className="auth-switch">{isLogin ? '처음 오셨나요?' : '이미 계정이 있나요?'} <Link to={isLogin ? '/signup' : '/login'}>{isLogin ? '회원가입' : '로그인'}</Link></p>
      </section>
    </main>
  )
}

