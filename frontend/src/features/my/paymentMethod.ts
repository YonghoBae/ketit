/** 마스킹된 카드번호를 뒤 4자리만 남겨 보여준다. 결제수단 화면과 체크아웃이 같이 쓴다. */
export function shortNumber(masked: string) { return masked.match(/\d{4}$/)?.[0] ? `•••• ${masked.slice(-4)}` : masked }

/**
 * 카드사 코드의 표시용 이름과 로고. **표시 전용이다** — 여기 없는 코드도 정상으로 받아
 * 로고 없이 코드 원문으로 그린다. 목록을 규범으로 만들지 않으려는 것이다. 등록 폼이
 * 카드사를 고르게 하려면 `docs/api/trade-api.md`가 먼저 값 목록을 정해야 한다.
 *
 * 로고 파일은 `public/payment/issuers/`에 있다(출처와 라이선스는 그 폴더의 README).
 */
const ISSUERS: Record<string, { name: string; logo: string }> = {
  SHINHAN: { name: '신한', logo: 'shinhan' },
  KB: { name: '국민', logo: 'kb' },
  HYUNDAI: { name: '현대', logo: 'hyundai' },
  SAMSUNG: { name: '삼성', logo: 'samsung' },
  LOTTE: { name: '롯데', logo: 'lotte' },
  HANA: { name: '하나', logo: 'hana' },
  NH: { name: '농협', logo: 'nh' },
  BC: { name: '비씨', logo: 'bc' },
}
export function issuer(code: string) {
  return ISSUERS[code] ?? { name: code, logo: null }
}
