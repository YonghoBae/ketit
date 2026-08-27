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
  const [evidence, setEvidence] = useState<string[]>([])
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
      <div className="rounded-md border border-orange bg-orange-soft p-4">
        <strong className="text-sm font-bold text-ink">{disputeCopy.banner}</strong>
        <p className="mt-1 text-xs leading-relaxed text-ink">{disputeCopy.bannerBody}</p>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-bold text-ink">{disputeCopy.reasonLegend}</legend>
        {disputeReasons.map((r) => (
          <label
            key={r.id}
            className={`flex min-h-[52px] cursor-pointer items-center gap-3 rounded-md border-2 px-4 py-2 text-sm ${
              reason === r.id
                ? 'border-green-deep bg-green-soft font-bold text-ink'
                : 'border-line bg-surface font-semibold text-ink'
            }`}
          >
            <input
              type="radio"
              name="dispute-reason"
              value={r.id}
              checked={reason === r.id}
              onChange={() => {
                setReason(r.id)
                setError('')
              }}
              className="size-5 shrink-0 accent-green-deep"
            />
            {r.label}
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

      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-bold text-ink">{disputeCopy.evidenceLegend}</span>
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
          className="min-h-[44px] rounded-md border border-line bg-surface p-2 text-sm text-ink file:mr-3 file:rounded-sm file:border-0 file:bg-soft file:px-3 file:py-2 file:text-sm file:font-semibold file:text-ink"
        />
        <span className="text-xs text-ink-secondary">
          {evidence.length} / {disputeCopy.evidenceMax}
          {evidence.length > 0 && ` · ${evidence.join(', ')}`}
        </span>
      </label>

      <div className="rounded-md bg-soft p-4">
        <strong className="text-sm font-bold text-ink">{disputeCopy.processTitle}</strong>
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
        className="min-h-[52px] rounded-md bg-green-deep text-base font-bold text-surface transition-colors hover:bg-green"
      >
        {disputeCopy.submitLabel}
      </button>
    </div>
  )
}
