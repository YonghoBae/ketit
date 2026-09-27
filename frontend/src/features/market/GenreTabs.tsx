import type { GenreOption } from './GenreChips'

/**
 * 홈 선반 위의 장르 선택. 알약 칩이 아니라 **텍스트 탭**이다.
 *
 * <p>칩은 테두리·배경·둥근 모서리를 한 줄에 여러 개 그려서, 바로 아래 포스터 카드와
 * 시각적으로 경쟁한다. 이 줄이 할 일은 선반의 내용을 바꾸는 것이지 스스로 눈에 띄는 것이
 * 아니다.
 *
 * <p>선택 표시는 채팅방 분류·MY 탭과 같은 방식이다 — 기준선 위에 밑줄 2px, 선택한 것만
 * 진한 초록과 굵은 글씨. 굵기와 색만으로 표시했더니 어느 장르를 보고 있는지 한눈에 안
 * 들어왔다. 같은 앱 안에서 탭 선택을 세 가지로 그리면 사용자가 매번 다시 배운다.
 *
 * <p>글자는 밑줄과 같은 `green-deep`이다. 두 화면이 쓰는 `brand-green`을 그대로 가져왔더니
 * 페이지 배경 대비가 1.67:1로 미선택 회색(4.89:1)보다 낮아, **선택한 탭이 가장 안 읽히는**
 * 상태가 됐다(실측). 그 두 화면은 흰 배경에 탭만 있고 여기는 아래에 포스터가 깔린다.
 *
 * <p>건수를 적지 않는다. 그 숫자는 "거래 가능한 매물이 있는 공연 수"인데 선반이 그리는 것은
 * "조회가 많은 상위 다섯"이라, `뮤지컬 12`를 눌렀는데 다섯 장이 나오는 어긋남이 생긴다 —
 * 옛 홈이 `서양음악(클래식) 1168`로 같은 불신을 만든 자리다.
 *
 * <p>선택 컨트롤이라 드래그로 넘기지 않는다. 가로로 넘치면 평범한 스크롤이다 — 끌어서
 * 넘기게 만들면 탭을 고르려는 손가락이 스크롤로 먹힌다(`features/common/Carousel` 주석).
 */
export default function GenreTabs({ options, selected, onSelect }: {
  options: GenreOption[]
  /** 빈 문자열이면 전체. */
  selected: string
  onSelect: (genre: string) => void
}) {
  if (options.length === 0) return null
  const tabs: GenreOption[] = [{ value: '', label: '전체', count: 0 }, ...options]

  return (
    <div role="group" aria-label="장르" className="-mx-4 flex gap-4 overflow-x-auto border-b border-line px-4 [scrollbar-width:none] md:-mx-6 md:px-6 [&::-webkit-scrollbar]:hidden">
      {tabs.map((option) => {
        const active = option.value === selected
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => onSelect(option.value)}
            className={`min-h-11 shrink-0 whitespace-nowrap border-b-2 text-[15px] tracking-[-0.03em] transition-colors ${
              active
                ? 'border-green-deep font-extrabold text-green-deep'
                : 'border-transparent font-medium text-muted hover:text-ink-secondary'
            }`}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
