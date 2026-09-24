/**
 * 전달 방법 라벨. 판매 등록 폼의 선택지(`sell/ListingEditor`)와 같은 말이다 — 화면마다 따로 적어
 * `현장 수령`·`현장 전달`, `기타`·`직접 협의`, `실물 배송`·`배송`으로 갈려 있었다.
 *
 * `SHIPPING`은 배송을 제공하지 않기로 한 뒤(2026-09-18) 옛 매물·주문을 읽기 위해서만 남은 값이다.
 * 라벨은 `배송` 하나로 둔다(`실물 배송`은 쓰지 않는 말이다, frontend/CLAUDE.md).
 */
export const DELIVERY_LABELS: Record<string, string> = {
  PIN: '모바일 PIN',
  ONSITE: '현장 전달',
  OTHER: '직접 협의',
  SHIPPING: '배송',
}

export const deliveryLabel = (method: string): string => DELIVERY_LABELS[method] ?? method
