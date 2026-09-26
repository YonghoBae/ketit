import { Link } from 'react-router'
import { cardClass } from '../../features/my/ui'
import { faqEntries, supportCenter } from '../../data/mockData'
import { useAuth } from '../../auth/AuthProvider'
import { supportEmail, supportMailto } from '../../config/support'

/** 원본 `support-center` 5654. FAQ는 네이티브 `<details>`로 편다. */
export default function SupportCenterPage() {
  const { user } = useAuth()
  const email = supportEmail()
  return (
    <div className="flex flex-col gap-5">
      <h1 className="sr-only">고객센터</h1>

      <section className={`${cardClass} text-center`}>
        <strong className="block text-base font-bold text-ink">{supportCenter.title}</strong>
        <p className="mt-1 text-xs text-ink-secondary">{supportCenter.description}</p>
        <Link
          to="/my/disputes"
          className="mt-3 flex min-h-[44px] items-center justify-center rounded-sm bg-ink px-4 text-sm font-bold text-surface"
        >
          분쟁 심사 내역 보기
        </Link>
      </section>

      <section>
        <h2 className="mb-2 px-1 text-base font-bold text-ink">자주 묻는 질문 (FAQ)</h2>
        <div className="divide-y divide-line-subtle overflow-hidden rounded-md bg-surface shadow-sm">
          {faqEntries.map((faq) => (
            <details key={faq.id} className="group">
              <summary className="flex min-h-[52px] cursor-pointer list-none items-center gap-3 px-4 py-3 text-sm font-semibold text-ink">
                <span className="min-w-0 flex-1">{faq.question}</span>
                <span className="shrink-0 text-xs text-ink-secondary group-open:hidden">
                  자세히 ›
                </span>
              </summary>
              <p className="px-4 pb-3 text-sm leading-relaxed text-ink-secondary">{faq.answer}</p>
            </details>
          ))}
        </div>
      </section>

      {/* 주소가 설정된 빌드에서만 연다. 답변 시간은 약속하지 않는다 — 정해 둔 응대 기준이 없다. */}
      {email && (
        <section className={`${cardClass} text-center`}>
          <strong className="block text-base font-bold text-ink">찾는 답이 없나요?</strong>
          <p className="mt-1 text-xs text-ink-secondary">메일 앱이 열리면 문의 내용을 적어 보내 주세요.</p>
          <a
            href={supportMailto(email, { memberId: user?.id ?? null, location: window.location.origin })}
            className="mt-3 flex min-h-[44px] items-center justify-center rounded-sm border border-line px-4 text-sm font-bold text-ink"
          >
            이메일로 문의하기
          </a>
        </section>
      )}
    </div>
  )
}
