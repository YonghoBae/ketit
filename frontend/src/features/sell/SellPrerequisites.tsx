import { Link } from 'react-router'
import Button from '../common/Button'
import { buttonClass } from '../common/buttonStyles'
import type { SellerEligibility } from './listingWorkspace'

/**
 * 판매 조건을 갖추지 못한 사람에게 보이는 `/sell` 본문.
 *
 * **폼 대신 이것만 그린다.** 예전에는 안내 배너를 띄운 채 아래에 `fieldset disabled`로 단계형
 * 폼 전체를 깔아 두었다. 쓸 수 없는 공연 검색·좌석 타일·가격 입력을 끝까지 스크롤하게 되고,
 * "판매 조건을 먼저 충족해주세요"가 배너·비활성 버튼·하단 문구로 세 번 반복됐다.
 *
 * 모달로 옮기지 않은 이유가 있다. 모달은 닫고 하던 일을 계속한다는 약속인데 여기서는 닫아도
 * 뒤에 할 일이 없고, 닫는 순간 왜 막혔는지가 화면에서 사라진다. 진입 자체를 막지 않는 이유도
 * 같다 — `/sell`은 하단 탭·데스크톱 헤더 등 여러 곳에서 들어오므로 링크마다 막으면 갈라진다.
 *
 * 끝난 조건도 함께 보여준다. 남은 것만 나열하면 둘 중 하나를 이미 했는지 알 수 없다.
 */
const STEP_PREVIEW = ['공연·회차', '좌석', '가격·전달', '확인'] as const

type Requirement = { done: boolean; label: string; note: string }

export default function SellPrerequisites({
  eligibility,
  onReload,
}: {
  eligibility: SellerEligibility
  onReload: () => void
}) {
  const suspended = eligibility.sellerStatus !== 'ACTIVE'
  const requirements: Requirement[] = [
    {
      done: eligibility.verifiedAccount,
      label: '정산 계좌 인증',
      note: eligibility.verifiedAccount ? '연결 완료' : '판매 대금을 받을 계좌를 연결해주세요',
    },
    {
      done: eligibility.activeCard,
      label: '결제수단 등록',
      note: eligibility.activeCard ? '등록 완료' : '사용 가능한 결제 카드가 필요합니다',
    },
  ]
  const remaining = requirements.filter((item) => !item.done).length

  // 세로 가운데 정렬. 헤더와 하단 탭을 뺀 높이를 채워 내용을 화면 중앙에 둔다 — 위로 쏠려 있으면
  // 아래 여백이 "잘린 폼"처럼 읽힌다. dvh라 모바일 주소창이 접혀도 어긋나지 않는다.
  return (
    <section
      role="alert"
      aria-label="판매 준비"
      className="grid min-h-[calc(100dvh-22rem)] content-center justify-items-center gap-6 py-4 text-center md:min-h-[26rem] md:py-10"
    >
      <div className="grid gap-2">
        <h2 className="text-xl font-extrabold text-ink">
          {suspended ? '지금은 판매할 수 없어요' : `판매를 시작하려면 ${remaining}가지가 남았어요`}
        </h2>
        {suspended && <p className="text-sm text-ink-secondary">판매가 제한된 계정입니다. 제재 상태를 확인해주세요.</p>}
      </div>

      {remaining > 0 && (
        <ul className="grid w-full max-w-sm gap-2 text-left">
          {requirements.map((item) => (
            <li
              key={item.label}
              className={`flex items-start gap-3 rounded-md border p-3 ${
                item.done ? 'border-line bg-soft' : 'border-orange bg-orange-soft'
              }`}
            >
              <span
                aria-hidden="true"
                className={`grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold ${
                  item.done ? 'bg-brand-green text-white' : 'border border-orange text-ink-secondary'
                }`}
              >
                {item.done ? '✓' : ''}
              </span>
              <span className="grid gap-0.5">
                <b className="text-sm font-bold text-ink">
                  {item.label}
                  <span className="sr-only">{item.done ? ' 완료' : ' 필요'}</span>
                </b>
                <span className="text-xs text-ink-secondary">{item.note}</span>
              </span>
            </li>
          ))}
        </ul>
      )}

      <div className="grid w-full max-w-sm gap-2">
        {/* 제재 중이라도 계좌·카드가 비어 있으면 링크를 남긴다. 제재가 풀린 뒤에도 필요한
            준비라서, 숨기면 지금 할 수 있는 유일한 일을 가리게 된다. */}
        {remaining > 0 && (
          <Link to="/my/payments" className={buttonClass()}>
            결제·정산 설정하러 가기
          </Link>
        )}
        <Button variant="secondary" onClick={onReload}>판매 조건 다시 확인</Button>
      </div>

      {/* 절차를 미리 보여 준다. 설명문을 늘리는 게 아니라 단계 이름만 놓는다. */}
      <div className="grid gap-2">
        <p className="text-xs font-bold text-ink-secondary">준비되면 이렇게 진행돼요</p>
        <ol className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs text-ink-secondary">
          {STEP_PREVIEW.map((step, index) => (
            <li key={step} className="flex items-center gap-2">
              {index > 0 && <span aria-hidden="true">→</span>}
              <span>{step}</span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
