import { useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router'
import { disputeCopy, disputeReasons } from '../data/mockData'
import { useStore } from '../data/store'

/**
 * 원본 dispute (5146). ESCROW-STATE-006 — `PAID`·`TICKET_SENT`만 `DISPUTED`로
 * 간다. 이미 그 밖의 상태인 주문은 신고 폼을 아예 열지 않고 거래 화면으로
 * 되돌린다(분쟁을 되돌리는 경로도 여기 없다).
 */
export default function DisputePage() {
  const { orderId } = useParams()
  const { getOrder, disputeOrder } = useStore()
  const navigate = useNavigate()
  const order = getOrder(orderId ?? '')
  const [reason, setReason] = useState('')
  const [detail, setDetail] = useState('')
  // 원본은 첨부 1건이 이미 붙은 상태로 열린다 (`티켓캡처.jpg`).
  const [evidence, setEvidence] = useState<string[]>(['티켓캡처.jpg'])
  const [error, setError] = useState('')

  if (!order) return <Navigate to="/" replace />
  if (order.status !== 'PAID' && order.status !== 'TICKET_SENT')
    return <Navigate to={`/trade/${order.id}`} replace />

  const submit = () => {
    // 트러스트 경계 — 고정 사유와 상세 설명이 없으면 상태를 바꾸지 않는다.
    if (!reason) {
      setError('신고 사유를 선택해주세요.')
      return
    }
    if (!detail.trim()) {
      setError('상세 내용을 입력해주세요.')
      return
    }
    disputeOrder(order.id)
    navigate(`/trade/${order.id}`, { replace: true })
  }

  return (
    <div className="flex flex-col gap-5">
      <h1 className="sr-only text-2xl font-bold text-ink md:not-sr-only">
        거래 문제 신고 (분쟁)
      </h1>

      {/* 원본 `.pause-hero` */}
      {/* 원본 `.pause-hero` — 테두리 없는 orange-soft 면. */}
      <div className="rounded-md bg-orange-soft p-4">
        <strong className="text-sm font-bold text-ink">{disputeCopy.banner}</strong>
        <p className="mt-1 text-xs leading-relaxed text-ink">{disputeCopy.bannerBody}</p>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-bold text-ink">{disputeCopy.reasonLegend}</legend>
        {/* 원본 `.reason-option` — 1px 테두리 13/14 패딩, 선택 시 2px + 패딩 1px 축소. */}
        {disputeReasons.map((r) => (
          <label
            key={r.id}
            className={`flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-md bg-surface text-sm ${
              reason === r.id
                ? 'border-2 border-ink px-[13px] py-[11px] font-bold text-ink'
                : 'border border-line px-3.5 py-3 font-semibold text-ink'
            }`}
          >
            {/* 원본 `.reason-option` — 레이블 좌, 라디오 우. */}
            <span>{r.label}</span>
            <input
              type="radio"
              name="dispute-reason"
              value={r.id}
              checked={reason === r.id}
              onChange={() => {
                setReason(r.id)
                setError('')
              }}
              className="size-[19px] shrink-0 accent-ink"
            />
          </label>
        ))}
      </fieldset>

      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-bold text-ink">{disputeCopy.detailLegend}</span>
        <textarea
          value={detail}
          onChange={(e) => {
            setDetail(e.target.value)
            setError('')
          }}
          rows={4}
          placeholder="문제 상황(예: 실제 발급된 좌석이 연석이 아님, 입장 거부 사유 등)을 구체적으로 입력해주세요."
          className="resize-none rounded-md border border-line bg-surface p-3 text-sm text-ink placeholder:text-ink-secondary focus:border-green focus:outline-none"
        />
      </label>

      {/* 원본 증빙 첨부 — 72px 점선 타일(`+`와 `n / 3`) + 첨부 파일명 칩.
          네이티브 파일 위젯은 시각 언어 밖이라 타일이 label로 감싸 가린다. */}
      <div className="flex flex-col gap-1.5">
        <span className="text-sm font-bold text-ink">{disputeCopy.evidenceLegend}</span>
        <div className="flex flex-wrap gap-2">
          <label className="flex size-[72px] cursor-pointer flex-col items-center justify-center gap-1 rounded-sm border border-dashed border-line bg-soft text-ink-secondary focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ink">
            <span aria-hidden="true" className="text-xl leading-none font-bold">
              +
            </span>
            <span className="text-[10px] tabular-nums">
              {evidence.length} / {disputeCopy.evidenceMax}
            </span>
            <input
              type="file"
              accept="image/*"
              multiple
              onChange={(e) =>
                setEvidence(
                  Array.from(e.target.files ?? [])
                    .slice(0, disputeCopy.evidenceMax)
                    .map((f) => f.name),
                )
              }
              aria-label={disputeCopy.evidenceLegend}
              className="sr-only"
            />
          </label>
          {evidence.map((name) => (
            <span
              key={name}
              className="flex size-[72px] items-center justify-center rounded-sm border border-line bg-soft px-1 text-center text-[10px] break-all text-ink-secondary"
            >
              {name}
            </span>
          ))}
        </div>
      </div>

      {/* 원본 `.reverse-explain` — 강조 카드는 통째로 초록을 입는다. */}
      <div className="rounded-md border border-green-line bg-green-soft p-4">
        <strong className="text-sm font-bold text-green-deep">{disputeCopy.processTitle}</strong>
        <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
          {disputeCopy.processBody}
        </p>
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-md bg-orange-soft px-4 py-3 text-sm font-bold text-ink"
        >
          {error}
        </p>
      )}

      <button
        type="button"
        onClick={submit}
        className="min-h-[52px] rounded-md bg-ink text-base font-bold text-surface transition-colors hover:bg-ink-secondary"
      >
        {disputeCopy.submitLabel}
      </button>
    </div>
  )
}
