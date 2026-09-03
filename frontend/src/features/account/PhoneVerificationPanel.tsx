import { useEffect, useState, type FormEvent } from 'react'
import { ApiError, accountApi, type PhoneVerificationRequest, type PhoneVerificationResult } from '../../api'
import { USE_MOCK_API } from '../../config/runtime'
import Button from '../common/Button'
import TextField from '../common/TextField'

const phonePattern = /^\d{10,11}$/
const codePattern = /^\d{6}$/

const errorMessages: Record<string, string> = {
  PHONE_NUMBER_TAKEN: '다른 계정에서 이미 인증한 번호입니다.',
  PHONE_CODE_EXPIRED: '인증 시간이 만료되었습니다. 새 코드를 요청해주세요.',
  PHONE_CODE_DISCARDED: '이 인증 코드는 더 이상 사용할 수 없습니다. 새 코드를 요청해주세요.',
  PHONE_CODE_MISMATCH: '인증 코드가 일치하지 않습니다.',
  PHONE_VERIFICATION_NOT_FOUND: '인증 요청을 찾을 수 없습니다. 새 코드를 요청해주세요.',
  FORBIDDEN: '이 인증 요청을 확인할 권한이 없습니다.',
  RATE_LIMITED: '요청이 너무 많습니다. 잠시 후 다시 시도해주세요.',
  VALIDATION_FAILED: '입력 형식을 다시 확인해주세요.',
}

function secondsUntil(value: string): number {
  return Math.max(0, Math.ceil((new Date(value).getTime() - Date.now()) / 1000))
}

function formatTimer(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

function maskPhoneNumber(phoneNumber: string): string {
  if (phoneNumber.length === 11) return `${phoneNumber.slice(0, 3)}-${phoneNumber.slice(3, 7).replace(/./g, '•')}-${phoneNumber.slice(7)}`
  if (phoneNumber.length === 10) return `${phoneNumber.slice(0, 3)}-${phoneNumber.slice(3, 6).replace(/./g, '•')}-${phoneNumber.slice(6)}`
  return phoneNumber.replace(/.(?=.{4})/g, '•')
}

export default function PhoneVerificationPanel({
  token,
  verifiedPhoneNumber,
  onVerified,
}: {
  token: string
  verifiedPhoneNumber: string | null
  onVerified: () => Promise<void>
}) {
  const [phoneNumber, setPhoneNumber] = useState('')
  const [code, setCode] = useState('')
  const [request, setRequest] = useState<PhoneVerificationRequest | null>(null)
  const [completed, setCompleted] = useState<PhoneVerificationResult | null>(null)
  const [remainingSeconds, setRemainingSeconds] = useState(0)
  const [remainingAttempts, setRemainingAttempts] = useState(0)
  const [phoneError, setPhoneError] = useState('')
  const [codeError, setCodeError] = useState('')
  const [message, setMessage] = useState('')
  const [syncWarning, setSyncWarning] = useState('')
  const [requesting, setRequesting] = useState(false)
  const [verifying, setVerifying] = useState(false)

  useEffect(() => {
    if (!request) return
    const update = () => setRemainingSeconds(secondsUntil(request.expiresAt))
    update()
    const timer = window.setInterval(update, 1_000)
    return () => window.clearInterval(timer)
  }, [request])

  const expired = Boolean(request) && remainingSeconds === 0

  async function requestCode(event: FormEvent) {
    event.preventDefault()
    const normalized = phoneNumber.replace(/\D/g, '')
    setPhoneError('')
    setCodeError('')
    setMessage('')
    setSyncWarning('')
    setCompleted(null)
    if (!phonePattern.test(normalized)) {
      setPhoneError('휴대전화번호 숫자 10~11자를 입력해주세요.')
      return
    }
    setRequesting(true)
    try {
      const next = await accountApi.requestPhoneVerification(token, normalized)
      setPhoneNumber(next.phoneNumber)
      setRequest(next)
      setRemainingSeconds(secondsUntil(next.expiresAt))
      setRemainingAttempts(next.remainingAttempts)
      setCode('')
      setMessage(`${maskPhoneNumber(next.phoneNumber)}로 인증 코드를 보냈습니다.`)
    } catch (cause) {
      if (cause instanceof ApiError) {
        setPhoneError(cause.fieldMessage('phoneNumber') ?? errorMessages[cause.code] ?? cause.userMessage)
      } else setPhoneError('인증 코드를 요청하지 못했습니다.')
    } finally {
      setRequesting(false)
    }
  }

  async function verifyCode(event: FormEvent) {
    event.preventDefault()
    setCodeError('')
    setMessage('')
    setSyncWarning('')
    if (!request || expired) {
      setCodeError('인증 시간이 만료되었습니다. 새 코드를 요청해주세요.')
      return
    }
    if (!codePattern.test(code)) {
      setCodeError('인증 코드 숫자 6자리를 입력해주세요.')
      return
    }
    setVerifying(true)
    try {
      const result = await accountApi.verifyPhone(token, request.id, code)
      setCompleted(result)
      setRequest(null)
      setCode('')
      setMessage('휴대전화 인증이 완료되었습니다.')
      try {
        await onVerified()
      } catch {
        setSyncWarning('인증은 완료됐지만 프로필을 새로 불러오지 못했습니다. 화면을 다시 열어 확인해주세요.')
      }
    } catch (cause) {
      if (cause instanceof ApiError) {
        if (['PHONE_CODE_EXPIRED', 'PHONE_CODE_DISCARDED', 'PHONE_VERIFICATION_NOT_FOUND'].includes(cause.code)) {
          setRemainingSeconds(0)
        }
        const nextAttempts = cause.code === 'PHONE_CODE_MISMATCH' || cause.code === 'VALIDATION_FAILED'
          ? Math.max(0, remainingAttempts - 1)
          : remainingAttempts
        setRemainingAttempts(nextAttempts)
        setCodeError(cause.fieldMessage('code') ?? errorMessages[cause.code] ?? cause.userMessage)
      } else setCodeError('인증 코드를 확인하지 못했습니다.')
    } finally {
      setVerifying(false)
    }
  }

  const currentVerifiedNumber = completed?.phoneNumber ?? verifiedPhoneNumber

  return (
    <section className="grid gap-5" aria-labelledby="phone-verification-title">
      <div>
        <p className="text-xs font-bold text-ink-secondary">휴대전화 인증</p>
        <h2 id="phone-verification-title" className="mt-1 text-lg font-black text-ink">
          {currentVerifiedNumber ? '인증된 번호 관리' : 'SMS 알림 받을 번호 인증'}
        </h2>
        {currentVerifiedNumber && (
          <p className="mt-2 rounded-md border border-green-line bg-green-soft px-3 py-2.5 text-sm font-bold text-green-deep">
            인증 완료 {maskPhoneNumber(currentVerifiedNumber)}
          </p>
        )}
        <p className="mt-2 text-xs leading-5 text-ink-secondary">
          코드는 6자리이며 발급 후 3분 동안 유효합니다. 5회 틀리면 새 코드를 받아야 합니다.
        </p>
      </div>

      {USE_MOCK_API && (
        <p className="rounded-md border border-green-line bg-green-soft px-3 py-2.5 text-xs leading-5 text-green-deep">
          현재 화면은 API 연동 미리보기입니다. 실제 SMS 수신과 인증 확인에는 인증 서버 연결이 필요합니다.
        </p>
      )}

      <form className="grid gap-3" onSubmit={requestCode} noValidate>
        <TextField
          label={currentVerifiedNumber ? '새 휴대전화번호' : '휴대전화번호'}
          type="tel"
          inputMode="numeric"
          autoComplete="tel"
          placeholder="01012345678"
          maxLength={13}
          value={phoneNumber}
          onChange={(event) => setPhoneNumber(event.target.value)}
          error={phoneError}
          disabled={requesting || verifying}
        />
        <Button type="submit" variant="secondary" busy={requesting} className="w-full">
          {requesting ? '전송 중…' : request ? '새 코드 다시 받기' : '인증 코드 받기'}
        </Button>
      </form>

      {request && (
        <form className="grid gap-3 border-t border-line pt-5" onSubmit={verifyCode} noValidate>
          {message && <p role="status" className="text-sm font-semibold text-green-deep">{message}</p>}
          <div className="flex items-center justify-between gap-3 text-xs text-ink-secondary">
            <span>남은 시간 <strong className={expired ? 'text-red-800' : 'text-ink'}>{formatTimer(remainingSeconds)}</strong></span>
            <span>남은 시도 <strong className="text-ink">{remainingAttempts}회</strong></span>
          </div>
          <TextField
            label="인증 코드"
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="숫자 6자리"
            maxLength={6}
            value={code}
            onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))}
            error={codeError || (expired ? '인증 시간이 만료되었습니다. 새 코드를 요청해주세요.' : undefined)}
            disabled={expired || verifying}
          />
          <Button type="submit" busy={verifying} disabled={expired || remainingAttempts === 0} className="w-full">
            {verifying ? '확인 중…' : '인증 완료하기'}
          </Button>
        </form>
      )}

      {!request && message && <p role="status" className="text-sm font-bold text-green-deep">{message}</p>}
      {syncWarning && <p role="alert" className="text-sm text-red-800">{syncWarning}</p>}
    </section>
  )
}
