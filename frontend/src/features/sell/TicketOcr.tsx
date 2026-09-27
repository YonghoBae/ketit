import { useEffect, useRef, useState } from 'react'
import { ApiError, type OcrAutofillResult } from '../../api'
import { USE_MOCK_API } from '../../config/runtime'
import Button from '../common/Button'
import FileAttachment from '../common/FileAttachment'
import { attachmentPolicies } from '../common/attachmentPolicy'
import type { ListingWorkspace } from './listingWorkspace'
import { ocrSuggestionRows } from './ocrSuggestions'

function requestMessage(error: unknown): string {
  if (error instanceof ApiError) {
    switch (error.code) {
      case 'IMAGE_TOO_LARGE':
      // 요청 전체가 서버 상한을 넘으면 컨트롤러에 닿기 전에 413으로 끊긴다. 판매자에게는 같은 말이다.
      case 'PAYLOAD_TOO_LARGE': return '5MB 이하의 이미지를 선택해주세요.'
      case 'IMAGE_TYPE_NOT_ALLOWED': return 'JPEG 또는 PNG 이미지를 선택해주세요.'
      case 'RATE_LIMITED': return '이미지는 1분에 5회까지 읽을 수 있어요. 잠시 후 다시 시도하거나 직접 입력해주세요.'
      case 'UNAUTHENTICATED': return '로그인 상태를 확인한 후 다시 시도해주세요.'
      default: return error.userMessage
    }
  }
  return '이미지를 전송하지 못했어요. 연결을 확인하고 다시 시도하거나 직접 입력해주세요.'
}

export default function TicketOcr({ api, token, disabled, onApply, variant = 'card' }: {
  api: ListingWorkspace; token: string; disabled: boolean; onApply: (result: OcrAutofillResult) => void
  /** `sheet`는 Modal 안에서 쓴다 — 제목·테두리는 Modal이 그리므로 본문만 남긴다. */
  variant?: 'card' | 'sheet'
}) {
  const [files, setFiles] = useState<File[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<OcrAutofillResult | null>(null)
  const [applied, setApplied] = useState(false)
  /** 응답은 왔는데 적용할 값이 없는 경우. 아무 상태도 안 두면 화면이 침묵한다.
   *  `partial`은 좌석 등은 읽었지만 공연을 못 찾은 경우다 — "읽어낸 정보가 없어요"라고 하면 거짓말이다. */
  const [empty, setEmpty] = useState<false | 'none' | 'partial'>(false)
  const [previewCase, setPreviewCase] = useState('normal')
  const request = useRef(0)
  const pending = useRef(false)
  useEffect(() => () => { request.current++ }, [])
  const clear = () => { request.current++; pending.current = false; setBusy(false); setResult(null); setError(''); setApplied(false); setEmpty(false) }
  const read = async () => {
    if (!files[0] || pending.current || disabled) return
    const id = ++request.current
    pending.current = true; setBusy(true); setError(''); setResult(null); setApplied(false); setEmpty(false)
    try {
      const response = await (async () => {
        if (USE_MOCK_API && import.meta.env.DEV && previewCase !== 'normal') {
          if (previewCase === 'network') throw new ApiError(0, 'NETWORK_ERROR', '미리보기 통신 오류')
          const empty: OcrAutofillResult = { performanceId: null, performanceTitle: null, sessionStartsAt: null, seatType: null, seatGrade: null, floor: null, zone: null, rowNo: null, seatNumbers: null, entryNo: null, faceValue: null }
          return previewCase === 'empty' ? empty : { ...empty, seatType: 'RESERVED' as const, rowNo: 12, seatNumbers: [5] }
        }
        return api.ocrAutofill(token, files[0])
      })()
      if (id !== request.current) return
      // 판독 실패는 통신 오류가 아니다. 그래서 error가 아니라 별도 상태로 알린다 —
      // 둘을 합치면 "다시 시도"가 맞는 안내인 것처럼 보이는데, 같은 사진은 다시 읽어도 같다.
      // 회차·좌석은 공연에 종속된 값이다. 공연을 특정하지 못한 부분 판독을 적용하면
      // 사용자가 나중에 고른 다른 공연에 티켓 정보가 잘못 붙을 수 있으므로 적용하지 않는다.
      if (response.performanceId !== null) setResult(response)
      else setEmpty(Object.values(response).some((value) => value !== null) ? 'partial' : 'none')
    } catch (failure) { if (id === request.current) setError(requestMessage(failure)) }
    finally { if (id === request.current) { pending.current = false; setBusy(false) } }
  }
  return <section className={variant === 'sheet' ? 'grid min-w-0 gap-4' : 'grid min-w-0 gap-4 rounded-lg border border-line bg-surface p-4 sm:p-6'} aria-label="티켓 이미지 자동 입력">
    {variant === 'card' && <h2 className="text-base font-extrabold">티켓 사진으로 채우기</h2>}
    {USE_MOCK_API && <p className="rounded-md bg-soft p-3 text-xs">미리보기에서는 실제 사진을 판독하지 않고 고정된 예시 결과를 보여줍니다.</p>}
    {USE_MOCK_API && import.meta.env.DEV && <label className="grid gap-2 text-xs text-ink-secondary">검증용 예시 응답
      <select className="min-h-11 rounded-md border border-line bg-surface px-3 text-sm text-ink" value={previewCase} disabled={busy || disabled} onChange={(event) => { clear(); setPreviewCase(event.target.value) }}>
        <option value="normal">정상 판독</option><option value="partial">부분 판독</option><option value="empty">빈 결과</option><option value="network">통신 오류</option>
      </select>
    </label>}
    <FileAttachment label="티켓 이미지" value={files} onChange={(next) => { clear(); setFiles(next) }} rules={attachmentPolicies.ocr} hint="JPEG·PNG · 새로 고르면 바뀌어요" busy={busy} disabled={disabled} error={error} />
    <div className="flex flex-wrap gap-2">
      <Button disabled={disabled || !files.length} busy={busy} onClick={() => void read()}>{busy ? '티켓 읽는 중…' : error ? '티켓 다시 읽기' : '티켓 읽기'}</Button>
      {(busy || result || error || empty) && <Button variant="secondary" disabled={disabled} onClick={clear}>직접 입력하기</Button>}
    </div>
    {result && <div className="grid gap-3 rounded-md bg-soft p-4">
      <h3 className="text-sm font-bold">읽은 정보 확인</h3>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">{ocrSuggestionRows(result).map(([label, value]) => <div key={label} className="contents"><dt className="text-ink-secondary">{label}</dt><dd className="break-words">{value}</dd></div>)}</dl>
      <p className="text-xs text-ink-secondary">적용 뒤 티켓과 비교해 확인해주세요. 매수와 판매가는 직접 정해요.</p>
      {result.performanceId === null && <p className="text-xs">공연은 아래에서 검색해 선택해주세요.</p>}
      <Button disabled={disabled} onClick={() => { onApply(result); setResult(null); setApplied(true) }}>확인한 정보 적용</Button>
    </div>}
    {/* 사진 탓을 하지 않는다. 서버는 키 없음·타임아웃·모델 오류도 전부 빈 결과로 돌려준다(LIST-OCR-004) —
        "사진이 흐리거나"라고 적으면 멀쩡한 사진을 다시 찍게 만든다. */}
    {empty && <p role="status" className="rounded-md bg-soft p-4 text-sm">{empty === 'partial'
      ? '공연을 찾지 못했어요. 아래에서 공연을 먼저 검색해 선택한 뒤 나머지를 직접 입력해주세요.'
      : '읽어낸 정보가 없어요. 다른 사진으로 다시 시도하거나 아래에서 직접 입력해주세요.'}</p>}
    {applied && <p role="status" className="text-sm">입력란에 적용했어요. 공연·회차·좌석을 확인하고 매수와 판매가를 입력해주세요.</p>}
  </section>
}
