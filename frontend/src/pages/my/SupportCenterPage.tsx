import { Link } from "react-router";
import { CheckCircleIcon, ShieldIcon, SlidersIcon } from "../../AppShell/icons";
import { IconCircle, cardClass } from "../../features/my/ui";
import { faqEntries, supportCenter } from "../../data/mockData";

/** 원본 `support-center`의 FAQ 줄별 `m-ico` 심볼. */
const faqIcon: Record<string, React.ReactNode> = {
  "faq-reverse": <CheckCircleIcon />,
  "faq-refund": <ShieldIcon />,
  "faq-agent": <SlidersIcon />,
};

/** 원본 `support-center` 5654. FAQ는 네이티브 `<details>`로 편다. */
export default function SupportCenterPage() {
  return (
    <div className="flex flex-col gap-5">
      <h1 className="sr-only">고객센터 & 1:1 문의</h1>

      <section className={`${cardClass} text-center`}>
        <strong className="block text-base font-bold text-ink">
          {supportCenter.title}
        </strong>
        <p className="mt-1 text-xs text-ink-secondary">
          {supportCenter.description}
        </p>
        <Link
          to="/chat"
          className="mt-3 flex min-h-[44px] items-center justify-center rounded-sm bg-ink px-4 text-sm font-bold text-surface"
        >
          {supportCenter.ctaLabel}
        </Link>
      </section>

      <section>
        <h2 className="mb-2 px-1 text-sm font-bold text-ink">
          자주 묻는 질문 (FAQ)
        </h2>
        {/* 원본 FAQ는 흰 카드 세 장이다 — 한 카드에 구분선으로 묶지 않는다. */}
        <div className="flex flex-col gap-2.5">
          {faqEntries.map((faq) => (
            <details
              key={faq.id}
              className="group overflow-hidden rounded-md bg-surface shadow-sm"
            >
              <summary className="flex min-h-[52px] cursor-pointer list-none items-center gap-3 px-4 py-3 text-sm font-semibold text-ink">
                <IconCircle>{faqIcon[faq.id]}</IconCircle>
                <span className="min-w-0 flex-1">{faq.question}</span>
                <span className="shrink-0 text-xs text-ink-secondary group-open:hidden">
                  자세히 ›
                </span>
              </summary>
              <p className="px-4 pb-3 text-sm leading-relaxed text-ink-secondary">
                {faq.answer}
              </p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
