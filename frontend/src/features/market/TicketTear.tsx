/**
 * 매물 카드의 절취선. 포스터(stub)와 본문 사이에 선다.
 *
 * 플렉스 자식이라 방향을 좌표로 잡지 않는다 — 가로 카드(row)에서는 세로선,
 * `md:flex-col`로 뒤집히는 마켓 카드에서는 가로선이 된다. 음수 마진이 카드
 * 패딩을 상쇄해 카드 바깥 모서리까지 닿고, 노치가 그 끝에 반씩 걸친다.
 *
 * **노치 색상.** 노치는 카드를 뚫린 것처럼 보이는 장치이므로, 노치 색상이 카드
 * 뒤의 배경색과 같아야 구멍처럼 읽힌다. 기본값은 `bg-page`로, 카드가 페이지
 * 배경에 직접 놓일 때(마켓 검색, 한 줄 검색) 쓴다. 카드가 흰색 컨테이너 안에
 * 놓일 때(챗봇 캐러셀)는 `notchClass="bg-surface"`를 넘겨 노치를 흰색으로 만든다.
 *
 * 카드에 그림자를 두면 페이지색 노치 뒤로 그림자가 남아 파인 게 아니라 붙은
 * 것처럼 보인다. 이 형태를 쓰는 카드는 그림자 대신 hover 이동을 쓴다.
 * (`filter: drop-shadow()`는 알파를 따라가므로 마스크와는 함께 쓸 수 있지만,
 * 노치 좌표를 알아야 해서 레이아웃이 잡아주는 지금 방식이 더 싸다.)
 *
 * 노치 지름 16px < 목록의 카드 간격 24px — 이웃 카드의 노치와 붙어 모래시계로
 * 보이지 않으려면 이 관계가 유지돼야 한다.
 */
const DOTS_Y =
  'bg-[repeating-linear-gradient(to_bottom,var(--color-muted2)_0_3px,transparent_3px_9px)]'

export default function TicketTear({ className = '', notchClass = 'bg-page' }: { className?: string; notchClass?: string }) {
  const NOTCH = `absolute size-4 rounded-full ${notchClass}`
  return (
    <div className={`relative -my-3 w-px shrink-0 self-stretch ${DOTS_Y} ${className}`}>
      <span
        aria-hidden="true"
        className={`${NOTCH} left-1/2 top-0 -translate-x-1/2 -translate-y-1/2 md:left-0 md:top-1/2`}
      />
      <span
        aria-hidden="true"
        className={`${NOTCH} bottom-0 left-1/2 -translate-x-1/2 translate-y-1/2 md:bottom-auto md:left-auto md:right-0 md:top-1/2 md:-translate-y-1/2 md:translate-x-1/2`}
      />
    </div>
  )
}
