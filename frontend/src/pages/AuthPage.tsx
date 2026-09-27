import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import BackButton from '../AppShell/BackButton'
import Brand from '../AppShell/Brand'
import { ApiError } from '../api'
import { useAuth } from '../auth/AuthProvider'
import { USE_MOCK_API } from '../config/runtime'
import PhoneVerificationPanel from '../features/account/PhoneVerificationPanel'
import { PASSWORD_HINT, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, newPasswordError } from '../features/account/passwordRules'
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

/**
 * 이메일 형식은 화면에서만 본다. 서버는 로그인에서 형식을 검사하지 않는다 — 검사하면
 * "형식이 틀린 이메일"이 422로, "없는 이메일"이 401로 갈려 계정 존재 여부가 샌다
 * (`ACC-AUTH-003`, 백엔드 `LoginRequest` 주석). 여기서 막는 것은 서버에 묻지 않고 끝나므로
 * 그 차이를 만들지 않는다.
 */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

/** 오류가 여럿일 때 초점을 줄 순서. 화면에 놓인 순서 그대로다. */
const FIELD_ORDER = ['nickname', 'email', 'password', 'passwordConfirm'] as const

type FormValues = { nickname: string; email: string; password: string; passwordConfirm: string }

/**
 * 제출 전 입력 검증. 필드별 메시지를 돌려주고, 빈 객체면 통과다.
 *
 * 서버가 같은 판정을 다시 하므로 여기를 통과한 값이 422로 되돌아올 수 있다 — 그건 정상이다.
 * 이 함수의 목적은 서버를 대신하는 것이 아니라, 왕복 한 번 없이도 어느 칸이 왜 잘못됐는지
 * 말해 주는 것이다.
 */
function validate(values: FormValues, isLogin: boolean): Record<string, string> {
  const errors: Record<string, string> = {}
  if (!isLogin && values.nickname === '') errors.nickname = '닉네임을 입력해주세요.'
  if (values.email === '') errors.email = '이메일을 입력해주세요.'
  else if (!EMAIL_PATTERN.test(values.email)) errors.email = '이메일 형식이 올바르지 않습니다.'
  // 길이 규칙은 가입에서만 본다. 로그인에서 막으면 규칙이 바뀌기 전에 가입한 사람이
  // 자기 비밀번호를 그대로 넣고도 제출조차 못 한다.
  const passwordError = isLogin ? (values.password === '' ? '비밀번호를 입력해주세요.' : '') : newPasswordError(values.password)
  if (passwordError) errors.password = passwordError
  // 확인 입력은 화면의 오타 방지 장치다. 서버로 보내지 않는다 — 보내면 같은 규칙이 두 곳에 생긴다.
  if (!isLogin && values.passwordConfirm !== values.password) errors.passwordConfirm = '비밀번호가 일치하지 않습니다.'
  return errors
}

/**
 * 코드 표에 없는 실패의 문구. 상태 코드를 그대로 읽어주지 않는다 —
 * "요청 처리에 실패했습니다. (403)"은 사용자가 할 수 있는 일을 하나도 말해주지 않는다.
 */
function fallbackMessage(status: number, isLogin: boolean): string {
  // 401은 로그인에서만 자격증명 실패다. 가입·인증은 토큰 없이 부르는 경로라 여기로 오지 않는다.
  if (status === 401 && isLogin) return errorMessages.AUTHENTICATION_FAILED
  if (status === 429) return errorMessages.RATE_LIMITED
  if (status === 0) return '서버에 연결할 수 없습니다. 잠시 후 다시 시도해주세요.'
  if (status >= 500) return '서버에 문제가 생겼습니다. 잠시 후 다시 시도해주세요.'
  return '지금은 요청을 처리할 수 없습니다. 잠시 후 다시 시도해주세요.'
}

/**
 * 띄울 문구를 고른다. 이 화면의 표 → `client.ts`의 공통 표 → 상태 코드별 대비책 순이다.
 *
 * `UNKNOWN_ERROR`는 서버가 구조화된 오류 본문을 주지 않았다는 뜻이다 — CORS 거부(403 +
 * `Invalid CORS request` 평문), 프록시의 HTML 오류 페이지 따위다. 그때 `userMessage`는
 * 상태 코드만 읽어주므로 쓰지 않는다.
 */
function resolveMessage(error: ApiError, isLogin: boolean): string {
  const known = errorMessages[error.code]
  if (known) return known
  if (error.code === 'UNKNOWN_ERROR') return fallbackMessage(error.status, isLogin)
  return error.userMessage
}

/** 첫 번째 잘못된 칸으로 초점을 옮긴다. 칸이 넷이라 어디가 문제인지 눈으로 찾게 두지 않는다. */
function focusFirstError(errors: Record<string, string>): void {
  const field = FIELD_ORDER.find((name) => errors[name])
  if (field) document.getElementById(`auth-${field}`)?.focus()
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
  // 가입이 EMAIL_DUPLICATE로 막히면 그 이메일 칸 아래에 로그인·비밀번호 찾기를 건다.
  // 이미 가입한 사람이 가입을 다시 시도한 경우가 대부분이라, 다른 이메일을 권하기보다
  // 그 계정으로 들어가는 길을 먼저 보여준다. 이메일을 고치면 거둔다.
  const [emailTaken, setEmailTaken] = useState(false)
  // 티켓은 id와 코드가 한 쌍이다 — 코드가 소유 증표라 id만 들고 있으면 가입이 403이다.
  const [ticket, setTicket] = useState<{ id: number; code: string } | null>(null)
  // 인증 티켓이 서버에서 무효가 되면 패널을 새로 마운트해 "코드 받기" 상태로 되돌린다.
  const [panelKey, setPanelKey] = useState(0)

  /** 고친 칸의 오류는 바로 지운다. 다음 제출까지 붉은 글씨를 남겨 두면 고친 줄 모른다. */
  function clearFieldError(field: string): void {
    setFieldErrors((current) => (field in current
      ? Object.fromEntries(Object.entries(current).filter(([name]) => name !== field))
      : current))
  }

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
    setEmailTaken(false)
    const verified = ticket
    if (!isLogin && verified === null) return
    const trimmedEmail = email.trim()
    const trimmedNickname = nickname.trim()
    const invalid = validate({ nickname: trimmedNickname, email: trimmedEmail, password, passwordConfirm }, isLogin)
    if (Object.keys(invalid).length > 0) {
      setFieldErrors(invalid)
      focusFirstError(invalid)
      return
    }
    setSubmitting(true)
    try {
      if (isLogin) await auth.login(trimmedEmail, password)
      else if (verified !== null) await auth.signup(trimmedEmail, password, trimmedNickname, verified.id, verified.code)
      navigate(destination, { replace: true })
    } catch (cause) {
      if (cause instanceof ApiError) {
        // FORBIDDEN도 티켓 문제다 — 코드가 티켓의 소유 증표라 불일치는 403으로 온다.
        // 가입 화면에만 있는 실패다. 로그인의 403은 티켓과 무관하므로 패널을 건드리지 않는다.
        if (!isLogin && (cause.code.startsWith('PHONE_') || cause.code === 'FORBIDDEN')) {
          setTicket(null)
          setPanelKey((value) => value + 1)
        }
        const serverFields: Record<string, string> = Object.fromEntries(cause.fieldErrors.map((item) => [item.field, item.message]))
        if (!isLogin && cause.code === 'EMAIL_DUPLICATE') {
          // 폼 아래 일반 오류로 두면 어느 칸의 문제인지, 무엇을 하면 되는지를 말하지 못한다.
          // 서버의 필드 문구(`다른 이메일을 입력해주세요.`)도 덮는다 — 바로 아래 링크가
          // 그 계정으로 로그인하라고 권하는데 위에서 다른 이메일을 쓰라고 하면 서로 어긋난다.
          serverFields.email = errorMessages.EMAIL_DUPLICATE
          setEmailTaken(true)
        } else {
          setError(resolveMessage(cause, isLogin))
        }
        setFieldErrors(serverFields)
        focusFirstError(serverFields)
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
          {!isLogin && <TextField id="auth-nickname" label="닉네임" value={nickname} onChange={(event) => { setNickname(event.target.value); clearFieldError('nickname') }} minLength={1} maxLength={30} required autoComplete="nickname" error={fieldErrors.nickname} />}
          {/* 로그인·가입 모두 `username`이다. 비밀번호 관리자는 이 값을 계정 식별자로 저장하고
              다음 로그인에 짝지어 채운다 — `email`이면 연락처 이메일로 읽어 비밀번호와 묶지 않는다.
              `type="email"`은 그대로 둔다(휴대폰 키보드에 @가 뜬다). */}
          <div className="grid gap-2">
            <TextField id="auth-email" label="이메일" type="email" value={email} onChange={(event) => { setEmail(event.target.value); clearFieldError('email'); setEmailTaken(false) }} maxLength={120} required autoComplete="username" error={fieldErrors.email} />
            {emailTaken && (
              <p className="text-sm text-ink-secondary">
                이미 가입했다면{' '}
                <Link className="inline-flex min-h-11 items-center font-extrabold text-brand-green" to="/login" state={{ from: destination }}>로그인</Link>
                하거나{' '}
                <Link className="inline-flex min-h-11 items-center font-extrabold text-brand-green" to="/password-reset">비밀번호 찾기</Link>
                를 이용해주세요.
              </p>
            )}
          </div>
          <TextField id="auth-password" label="비밀번호" type="password" revealable value={password} onChange={(event) => { setPassword(event.target.value); clearFieldError('password') }} minLength={PASSWORD_MIN_LENGTH} maxLength={PASSWORD_MAX_LENGTH} required autoComplete={isLogin ? 'current-password' : 'new-password'} error={fieldErrors.password} hint={!isLogin ? PASSWORD_HINT : undefined} />
          {!isLogin && <TextField id="auth-passwordConfirm" label="비밀번호 확인" type="password" revealable value={passwordConfirm} onChange={(event) => { setPasswordConfirm(event.target.value); clearFieldError('passwordConfirm') }} minLength={PASSWORD_MIN_LENGTH} maxLength={PASSWORD_MAX_LENGTH} required autoComplete="new-password" error={fieldErrors.passwordConfirm} />}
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

