import { cardClass } from '../../features/my/ui'
import { addresses } from '../../data/mockData'

/** 원본 `address-manage` 5499. 우측 `+ 추가`·`수정`은 원본에서 동작이 없어 옮기지 않았다. */
export default function AddressManagePage() {
  return (
    <div className="flex flex-col gap-3">
      <h1 className="sr-only">주소록 관리</h1>
      {addresses.map((address) => (
        <section key={address.id} className={cardClass}>
          <div className="flex flex-wrap items-center gap-2">
            <strong className="text-sm font-bold text-ink">{address.label}</strong>
            {address.isDefault && (
              <span className="rounded-pill bg-green-soft px-2 py-0.5 text-xs font-bold text-green-deep">
                기본
              </span>
            )}
          </div>
          <p className="mt-1.5 text-sm leading-relaxed text-ink">{address.address}</p>
          <p className="mt-1 text-xs text-ink-secondary">{address.receiver}</p>
        </section>
      ))}
    </div>
  )
}
