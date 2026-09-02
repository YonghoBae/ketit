import { urgentItems, won } from '../../data/mockData'

export default function UrgentStrip() {
  return (
    <section aria-labelledby="urgent-heading">
      <div className="mb-2.5 flex items-baseline justify-between gap-2">
        <h2 id="urgent-heading" className="text-sm font-extrabold text-ink">
          마감임박
        </h2>
        <span className="text-xs font-semibold text-ink-secondary">가격이 곧 움직여요</span>
      </div>
      <ul className="grid grid-cols-2 gap-2.5">
        {urgentItems.map((item) => (
          <li
            key={item.id}
            className="flex gap-2 rounded-md border border-line bg-surface p-2 shadow-sm"
          >
            <img
              src={item.poster}
              alt=""
              width={320}
              height={440}
              className="aspect-[8/11] w-10 shrink-0 rounded-sm object-cover"
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-ink-secondary">{item.label}</p>
              {/* 마감 카운트다운은 오렌지 **판**(면 + 테두리) 위의 ink 글자다 —
                  흰 배경 위 오렌지 글자는 3.05:1이라 AA를 못 넘긴다. 인하 예고는 초록 글자. */}
              <p
                className={`mt-0.5 text-base font-extrabold tabular-nums ${
                  item.deadline
                    ? 'inline-block whitespace-nowrap rounded-sm border border-orange bg-orange-soft px-1.5 text-ink'
                    : 'text-green-deep'
                }`}
              >
                {item.value}
              </p>
              <p className="mt-1 truncate text-[11px] text-ink-secondary">
                {item.title} · {won(item.price)}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
