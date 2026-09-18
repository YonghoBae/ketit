/** 마스킹된 카드번호를 뒤 4자리만 남겨 보여준다. 결제수단 화면과 체크아웃이 같이 쓴다. */
export function shortNumber(masked: string) { return masked.match(/\d{4}$/)?.[0] ? `•••• ${masked.slice(-4)}` : masked }

/**
 * 토스 카드사 코드의 표시용 이름과 로고. 값은 토스 기관 코드 문서의 것을 그대로 옮겼다
 * (https://docs.tosspayments.com/codes/org-codes, 2026-09-14 확인).
 *
 * **코드가 항상 숫자는 아니다** — 우리카드(우리 매입)는 `W1`이다. 숫자로 파싱하지 않는다.
 * 우리카드는 매입사에 따라 코드가 둘로 갈린다(`33` BC 매입 / `W1` 우리 매입).
 *
 * **표시 전용이다** — 여기 없는 코드도 정상으로 받아 로고 없이 코드 원문으로 그린다.
 * 목록을 규범으로 만들지 않으려는 것이다. 허용값을 정하는 곳은 제공자이지 이 파일이 아니다.
 *
 * 로고 파일은 `public/payment/issuers/`에 있다(출처와 라이선스는 그 폴더의 README).
 * 로고가 없는 카드사는 이름만 둔다 — 이름이라도 코드보다 낫다.
 */
const ISSUERS: Record<string, { name: string; logo: string | null }> = {
  '41': { name: '신한', logo: 'shinhan' },
  '11': { name: '국민', logo: 'kb' },
  '61': { name: '현대', logo: 'hyundai' },
  '51': { name: '삼성', logo: 'samsung' },
  '71': { name: '롯데', logo: 'lotte' },
  '21': { name: '하나', logo: 'hana' },
  '91': { name: '농협', logo: 'nh' },
  '31': { name: '비씨', logo: 'bc' },
  '33': { name: '우리', logo: null },
  W1: { name: '우리', logo: null },
  '15': { name: '카카오뱅크', logo: null },
  '24': { name: '토스뱅크', logo: null },
  '36': { name: '씨티', logo: null },
  '30': { name: '산업', logo: null },
  '34': { name: '수협', logo: null },
  '35': { name: '전북', logo: null },
  '37': { name: '우체국', logo: null },
  '38': { name: '새마을', logo: null },
  '39': { name: '저축', logo: null },
  '42': { name: '제주', logo: null },
  '46': { name: '광주', logo: null },
  '62': { name: '신협', logo: null },
  /** 제공자가 발급사를 알려주기 전의 값. 서버가 등록 확정 전에 넣는다. */
  UNKNOWN: { name: '카드', logo: null },
}
export function issuer(code: string) {
  return ISSUERS[code] ?? { name: code, logo: null }
}
