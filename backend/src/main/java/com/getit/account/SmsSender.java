package com.getit.account;

/**
 * SMS 한 통 발송. <b>DB 트랜잭션 밖에서만 부른다.</b>
 *
 * <p>제공자 연동의 정본은 {@code S15P21B105-23}(웹 알림 저장과 커밋 후 SMS)이며, 여기서는
 * 인증코드 발송에 필요한 최소 접점만 선언한다. 진짜 구현이 {@code @Service}로 등록되면
 * {@link SmsSenderFallbackConfig 로깅 스텁}는 자동으로 물러난다.
 *
 * <p>인증코드 SMS는 {@code ACC-PHONE-004}의 "인증된 번호에만 발송" 규칙의 적용 대상이 아니다 —
 * 인증되기 <b>전에</b> 그 번호로 보내는 것이 이 SMS의 목적이다. 거래 알림 SMS는 그 규칙을
 * 따르며 {@link com.getit.contract.NotificationService}가 소유한다.
 */
public interface SmsSender {

    /**
     * @param phoneNumber 수신 번호(숫자만)
     * @param text        본문. 실패는 예외로 던지지 않고 구현체가 삼킨다 — 발송 실패가 인증을
     *                    성립시키지도, 이미 커밋된 인증 요청을 되돌리지도 않는다
     */
    void send(String phoneNumber, String text);
}
