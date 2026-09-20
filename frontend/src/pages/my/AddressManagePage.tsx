import { useState } from 'react'
import { cardClass } from '../../features/my/ui'
import { useStore } from '../../data/store'

const field =
  'min-h-[44px] w-full rounded-sm border border-line bg-surface px-3 text-sm text-ink focus:border-green focus:outline-none'

type Draft = { label: string; address: string; receiver: string; isDefault: boolean }

const blank: Draft = { label: '', address: '', receiver: '', isDefault: false }

/**
 * 원본 `address-manage` 5499. 주소록 **관리** 화면이므로 실제로 고칠 수 있어야 한다 —
 * 목록만 그리는 화면은 관리하지 않는다. 주소는 프로토타입 안에서 정직하게 다룰 수
 * 있는 상태라 store에 실제로 쓴다.
 */
export default function AddressManagePage() {
  const { addresses, addAddress, updateAddress } = useStore()
  /** `'new'`면 추가 폼, 주소 id면 그 줄의 수정 폼, null이면 닫힘. */
  const [editing, setEditing] = useState<string | null>(null)
  const [draft, setDraft] = useState<Draft>(blank)
  const [error, setError] = useState('')

  function open(id: string) {
    const found = addresses.find((a) => a.id === id)
    setDraft(
      found
        ? {
            label: found.label,
            address: found.address,
            receiver: found.receiver,
            isDefault: found.isDefault,
          }
        : blank,
    )
    setError('')
    setEditing(id)
  }

  function save(e: React.FormEvent) {
    e.preventDefault()
    if (!draft.label.trim() || !draft.address.trim() || !draft.receiver.trim()) {
      setError('배송지 이름 · 주소 · 받는 분을 모두 입력해주세요.')
      return
    }
    const patch = {
      label: draft.label.trim(),
      address: draft.address.trim(),
      receiver: draft.receiver.trim(),
      isDefault: draft.isDefault,
    }
    if (editing === 'new') addAddress(patch)
    else if (editing) updateAddress(editing, patch)
    setEditing(null)
    setError('')
  }

  const form = (
    <form onSubmit={save} noValidate className={`${cardClass} flex flex-col gap-3`}>
      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-bold text-ink-secondary">배송지 이름</span>
        <input
          className={field}
          value={draft.label}
          onChange={(e) => setDraft({ ...draft, label: e.target.value })}
          placeholder="예: 우리집"
        />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-bold text-ink-secondary">주소</span>
        <input
          className={field}
          value={draft.address}
          onChange={(e) => setDraft({ ...draft, address: e.target.value })}
          placeholder="예: 서울특별시 강남구 테헤란로 124"
        />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-bold text-ink-secondary">받는 분 · 연락처</span>
        <input
          className={field}
          value={draft.receiver}
          onChange={(e) => setDraft({ ...draft, receiver: e.target.value })}
          placeholder="예: 제이엠 · 010-0000-0000"
        />
      </label>
      <label className="flex min-h-[44px] items-center gap-2">
        <input
          type="checkbox"
          checked={draft.isDefault}
          onChange={(e) => setDraft({ ...draft, isDefault: e.target.checked })}
          className="h-4 w-4 accent-ink"
        />
        <span className="text-sm text-ink">기본 배송지로 설정</span>
      </label>
      {error && (
        <p
          role="alert"
          className="rounded-sm bg-orange-soft px-3 py-2 text-sm font-semibold text-ink"
        >
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button
          type="submit"
          className="min-h-[44px] flex-1 rounded-md bg-ink px-3 text-sm font-bold text-surface transition-opacity hover:opacity-90"
        >
          저장
        </button>
        <button
          type="button"
          onClick={() => setEditing(null)}
          className="min-h-[44px] flex-1 rounded-md border border-line px-3 text-sm font-semibold text-ink"
        >
          취소
        </button>
      </div>
    </form>
  )

  return (
    <div className="flex flex-col gap-3">
      <h1 className="sr-only">주소록 관리</h1>
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => open('new')}
          className="min-h-[44px] px-2 text-sm font-bold text-brand-green"
        >
          + 배송지 추가
        </button>
      </div>
      {editing === 'new' && form}

      {addresses.length === 0 && (
        <p className="rounded-md bg-surface p-6 text-center text-sm text-ink-secondary shadow-sm">
          등록된 배송지가 없어요.
        </p>
      )}

      {addresses.map((address) =>
        editing === address.id ? (
          <div key={address.id}>{form}</div>
        ) : (
          <section key={address.id} className={cardClass}>
            <div className="flex flex-wrap items-center gap-2">
              <strong className="text-sm font-bold text-ink">{address.label}</strong>
              {address.isDefault && (
                <span className="rounded-pill bg-green-soft px-2 py-0.5 text-xs font-bold text-brand-green">
                  기본
                </span>
              )}
              <button
                type="button"
                onClick={() => open(address.id)}
                aria-label={`${address.label} 수정`}
                className="ml-auto min-h-[44px] px-2 text-sm font-semibold text-ink-secondary"
              >
                수정
              </button>
            </div>
            <p className="mt-1.5 text-sm leading-relaxed text-ink">{address.address}</p>
            <p className="mt-1 text-xs text-ink-secondary">{address.receiver}</p>
          </section>
        ),
      )}
    </div>
  )
}
