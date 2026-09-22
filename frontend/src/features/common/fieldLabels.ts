/**
 * 서버 필드 오류(`ApiError.fieldErrors[].field`)를 화면 라벨로 옮기는 **공용** 사전.
 *
 * `FieldErrors`가 기본으로 쓴다. 화면마다 사전을 따로 들면 같은 필드가 화면마다 다른
 * 이름으로 불리므로, 새 필드는 여기에 추가하고 화면별 `labels`는 덮어쓰기로만 쓴다.
 *
 * 여기에 없는 필드는 영문 이름을 노출하는 대신 메시지만 보여준다 — 사용자에게
 * `listingVersion`은 아무 뜻도 없다(`FieldErrors` 참고).
 */
export const fieldLabels: Record<string, string> = {
  // 계정
  nickname: '닉네임', email: '이메일', password: '비밀번호', newPassword: '새 비밀번호',
  passwordConfirm: '비밀번호 확인', phoneNumber: '휴대전화 번호', authCode: '인증 코드',
  // 매물
  performanceId: '공연', sessionId: '공연 회차', sessionStartsAt: '공연 회차 일시',
  quantity: '매수', seatType: '좌석 형태', seatGrade: '좌석 등급', seatGrades: '좌석 등급',
  floor: '층', floors: '층', zone: '구역', rowNo: '열', seatNumbers: '좌석 번호',
  entryNo: '입장 번호', sellerAttestedAdjacent: '연석 보증', adjacentOnly: '연석 조건',
  maxFrontNumber: '앞번호 상한', delivery: '전달 방법', deliveryMethods: '전달 방법',
  type: '판매 방식', price: '판매가', faceValue: '정가', negotiable: '가격제안 허용',
  description: '설명',
  'dutch.startPrice': '시작가', 'dutch.floorPrice': '최저가',
  'dutch.stepAmount': '하락폭', 'dutch.stepIntervalMin': '하락 간격',
  // 자동구매
  maxUnitPrice: '장당 최대가격', paymentMethodId: '자동결제 카드', expiresAt: '대기 시간',
  minSellerReviewScore: '판매자 최소 평점',
  // 거래·가격제안·분쟁·후기
  offeredPrice: '제안가', reason: '사유', resolution: '판정', note: '판정 메모',
  score: '평점', comment: '리뷰 내용', evidence: '증빙',
  // 결제수단·정산 계좌
  alias: '카드 별칭', cardNumber: '카드번호', cardExpirationYear: '유효기간 연도',
  cardExpirationMonth: '유효기간 월', cardPassword: '카드 비밀번호',
  customerIdentityNumber: '생년월일 또는 사업자등록번호',
  bankCode: '은행', accountNo: '계좌번호', holderName: '예금주명',
}
